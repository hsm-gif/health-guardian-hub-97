import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { CalendarIcon, Check, X, CheckCheck, Trash2, Copy, Phone, Mail } from "lucide-react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/appointments")({
  component: AppointmentsPage,
});

type Appointment = {
  id: string;
  patient_name: string;
  patient_phone: string;
  patient_email: string | null;
  reason: string | null;
  requested_at: string;
  status: string;
  created_at: string;
};

const STATUS_VARIANTS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300",
  approved: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  rejected: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  completed: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300",
  cancelled: "bg-muted text-muted-foreground",
};

function AppointmentsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [items, setItems] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("upcoming");
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("appointments")
      .select("*")
      .eq("doctor_id", user.id)
      .order("requested_at", { ascending: true });
    setItems((data ?? []) as Appointment[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, [user]);

  const bookingUrl = useMemo(() => {
    if (!user || typeof window === "undefined") return "";
    return `${window.location.origin}/book/${user.id}`;
  }, [user]);

  const copyLink = async () => {
    await navigator.clipboard.writeText(bookingUrl);
    toast.success(t("link_copied"));
  };

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("saved"));
    load();
  };

  const remove = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("appointments").delete().eq("id", id);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("deleted"));
    load();
  };

  const now = Date.now();
  const filtered = useMemo(() => {
    if (tab === "upcoming") return items.filter((a) => new Date(a.requested_at).getTime() >= now);
    if (tab === "past") return items.filter((a) => new Date(a.requested_at).getTime() < now);
    return items;
  }, [items, tab, now]);

  const datesWithAppointments = useMemo(() => {
    return items.map((a) => new Date(a.requested_at));
  }, [items]);

  const dayItems = useMemo(() => {
    if (!selectedDate) return [];
    return items.filter(
      (a) =>
        format(new Date(a.requested_at), "yyyy-MM-dd") ===
        format(selectedDate, "yyyy-MM-dd"),
    );
  }, [items, selectedDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t("appointments")}</h1>
        <Button onClick={copyLink} variant="outline" size="sm">
          <Copy className="me-2 h-4 w-4" />
          {t("copy_booking_link")}
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[auto_1fr]">
        <Card className="p-3">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={setSelectedDate}
            modifiers={{ booked: datesWithAppointments }}
            modifiersClassNames={{
              booked: "relative after:absolute after:bottom-1 after:left-1/2 after:-translate-x-1/2 after:h-1 after:w-1 after:rounded-full after:bg-primary",
            }}
            className="p-3 pointer-events-auto"
          />
          {selectedDate && (
            <div className="mt-3 border-t pt-3">
              <p className="mb-2 flex items-center gap-2 text-sm font-medium">
                <CalendarIcon className="h-4 w-4" />
                {format(selectedDate, "PPP")}
              </p>
              {dayItems.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t("no_appointments")}</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {dayItems.map((a) => (
                    <li key={a.id} className="flex justify-between gap-2">
                      <span>{format(new Date(a.requested_at), "HH:mm")} — {a.patient_name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Card>

        <div>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="upcoming">{t("upcoming")}</TabsTrigger>
              <TabsTrigger value="past">{t("past")}</TabsTrigger>
              <TabsTrigger value="all">{t("all")}</TabsTrigger>
            </TabsList>
            <TabsContent value={tab} className="mt-4 space-y-3">
              {loading ? (
                <p className="text-muted-foreground">{t("loading")}</p>
              ) : filtered.length === 0 ? (
                <Card className="p-8 text-center text-muted-foreground">{t("no_appointments")}</Card>
              ) : (
                filtered.map((a) => (
                  <Card key={a.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="font-semibold">{a.patient_name}</p>
                          <Badge className={cn("border-0", STATUS_VARIANTS[a.status])}>
                            {t(`status_${a.status}` as never)}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {format(new Date(a.requested_at), "PPP — HH:mm")}
                        </p>
                        <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" />
                            <a href={`tel:${a.patient_phone}`} className="hover:underline">
                              {a.patient_phone}
                            </a>
                          </span>
                          {a.patient_email && (
                            <span className="flex items-center gap-1">
                              <Mail className="h-3.5 w-3.5" />
                              {a.patient_email}
                            </span>
                          )}
                        </div>
                        {a.reason && <p className="text-sm">{a.reason}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {a.status === "pending" && (
                          <>
                            <Button size="sm" onClick={() => updateStatus(a.id, "approved")}>
                              <Check className="me-1 h-4 w-4" />
                              {t("approve")}
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => updateStatus(a.id, "rejected")}>
                              <X className="me-1 h-4 w-4" />
                              {t("reject")}
                            </Button>
                          </>
                        )}
                        {a.status === "approved" && (
                          <Button size="sm" variant="outline" onClick={() => updateStatus(a.id, "completed")}>
                            <CheckCheck className="me-1 h-4 w-4" />
                            {t("mark_completed")}
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => remove(a.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))
              )}
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

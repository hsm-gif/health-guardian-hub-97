import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Loader2,
  Plus,
  ExternalLink,
  Phone,
  CheckCircle2,
  SkipForward,
  Megaphone,
  Trash2,
} from "lucide-react";
import { AdsCarousel } from "@/components/ads/AdsCarousel";
import { useI18n, fmt } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/clinic/queue")({
  component: QueueManagementPage,
});

type Clinic = { id: string; slug: string; name: string };
type Queue = {
  id: string;
  clinic_id: string;
  ticket_number: number;
  patient_name: string;
  patient_phone: string | null;
  status: string;
  priority: number;
  created_at: string;
  called_at: string | null;
};

function QueueManagementPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicId, setClinicId] = useState<string>("");
  const [queue, setQueue] = useState<Queue[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(true);

  const clinic = clinics.find((c) => c.id === clinicId);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: members } = await supabase
        .from("clinic_members")
        .select("clinic_id, clinics(id, slug, name)")
        .eq("user_id", user.id);
      const list = (members ?? []).map((m) => m.clinics).filter(Boolean) as Clinic[];
      setClinics(list);
      if (list[0]) setClinicId(list[0].id);
      setLoading(false);
    })();
  }, [user]);

  const reload = async () => {
    if (!clinicId) return;
    const { data } = await supabase
      .from("waiting_room_queue")
      .select("*")
      .eq("clinic_id", clinicId)
      .gte("created_at", new Date(new Date().setHours(0, 0, 0, 0)).toISOString())
      .order("ticket_number", { ascending: true });
    setQueue((data ?? []) as Queue[]);
  };

  useEffect(() => {
    if (!clinicId) return;
    reload();
    const channel = supabase
      .channel(`queue-mgmt-${clinicId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "waiting_room_queue",
          filter: `clinic_id=eq.${clinicId}`,
        },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [clinicId]);

  const addTicket = async () => {
    if (!clinicId || !name.trim()) return;
    const next = (queue.at(-1)?.ticket_number ?? 0) + 1;
    const { error } = await supabase.from("waiting_room_queue").insert({
      clinic_id: clinicId,
      ticket_number: next,
      patient_name: name.trim(),
      patient_phone: phone.trim() || null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    setName("");
    setPhone("");
    toast.success(fmt(t("q_ticket_added"), { n: next }));
  };

  const updateStatus = async (id: string, status: string, extra: Record<string, unknown> = {}) => {
    const { error } = await supabase
      .from("waiting_room_queue")
      .update({ status, ...extra })
      .eq("id", id);
    if (error) toast.error(error.message);
  };

  const callPatient = (q: Queue) =>
    updateStatus(q.id, "called", { called_at: new Date().toISOString() });
  const startServing = (q: Queue) =>
    updateStatus(q.id, "serving", { served_at: new Date().toISOString() });
  const finishPatient = (q: Queue) =>
    updateStatus(q.id, "done", { done_at: new Date().toISOString() });
  const skipPatient = (q: Queue) => updateStatus(q.id, "skipped");
  const removeTicket = async (id: string) => {
    if (!confirm(t("q_confirm_delete"))) return;
    await supabase.from("waiting_room_queue").delete().eq("id", id);
  };

  if (loading) {
    return (
      <div className="container mx-auto py-12">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (clinics.length === 0) {
    return (
      <div className="container mx-auto py-12 text-center">
        <p className="text-muted-foreground">
          {t("queue_no_clinic")}{" "}
          <Link to="/clinic/manage" className="text-primary underline">
            {t("common_create_clinic")}
          </Link>
        </p>
      </div>
    );
  }

  const active = queue.filter((q) => ["waiting", "called", "serving"].includes(q.status));
  const finished = queue.filter((q) => ["done", "skipped"].includes(q.status));

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t("nav_queue")}</h1>
          <p className="text-sm text-muted-foreground">{t("q_today_tickets")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={clinicId} onValueChange={setClinicId}>
            <SelectTrigger aria-label={t("common_clinic")} className="w-[220px]">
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
          {clinic && (
            <Button asChild variant="outline">
              <a href={`/display/${clinic.slug}`} target="_blank" rel="noreferrer">
                <ExternalLink className="h-4 w-4" /> {t("q_display_screen")}
              </a>
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[180px]">
              <Label>{t("patient_name")}</Label>
              <Input
                aria-label={t("patient_name")}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="flex-1 min-w-[160px]">
              <Label>{t("phone")}</Label>
              <Input
                aria-label={t("phone")}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <Button onClick={addTicket}>
              <Plus className="h-4 w-4" /> {t("q_add_ticket")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>{t("dash_patient")}</TableHead>
                <TableHead>{t("dash_status")}</TableHead>
                <TableHead className="text-end">{t("common_actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {active.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center text-muted-foreground">
                    {t("q_empty")}
                  </TableCell>
                </TableRow>
              )}
              {active.map((q) => (
                <TableRow key={q.id}>
                  <TableCell className="text-xl font-bold tabular-nums">
                    {String(q.ticket_number).padStart(3, "0")}
                  </TableCell>
                  <TableCell>
                    <div>{q.patient_name}</div>
                    {q.patient_phone && (
                      <div className="text-xs text-muted-foreground">{q.patient_phone}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={q.status === "serving" ? "default" : "secondary"}>
                      {statusLabel(t, q.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end space-x-1">
                    {q.status === "waiting" && (
                      <Button size="sm" variant="outline" onClick={() => callPatient(q)}>
                        <Megaphone className="h-4 w-4" /> {t("q_call")}
                      </Button>
                    )}
                    {q.status === "called" && (
                      <Button size="sm" variant="outline" onClick={() => startServing(q)}>
                        <Phone className="h-4 w-4" /> {t("st_serving")}
                      </Button>
                    )}
                    {(q.status === "called" || q.status === "serving") && (
                      <Button size="sm" onClick={() => finishPatient(q)}>
                        <CheckCircle2 className="h-4 w-4" /> {t("q_finish")}
                      </Button>
                    )}
                    <Button
                      aria-label={t("a11y_skip")}
                      size="sm"
                      variant="ghost"
                      onClick={() => skipPatient(q)}
                    >
                      <SkipForward className="h-4 w-4" />
                    </Button>
                    <Button
                      aria-label={t("delete")}
                      size="sm"
                      variant="ghost"
                      onClick={() => removeTicket(q.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {finished.length > 0 && (
        <Card>
          <CardContent className="p-4">
            <div className="mb-2 text-sm text-muted-foreground">
              {fmt(t("queue_finished_n"), { n: finished.length })}
            </div>
            <div className="flex flex-wrap gap-2">
              {finished.map((q) => (
                <Badge key={q.id} variant="outline" className="tabular-nums">
                  #{String(q.ticket_number).padStart(3, "0")} · {q.patient_name}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {clinic && (
        <Card>
          <CardContent className="space-y-2 p-4">
            <div className="text-sm font-semibold">{t("q_ads_preview")}</div>
            <p className="text-xs text-muted-foreground">
              {fmt(t("queue_on_display"), { clinic: clinic.name })}
            </p>
            <AdsCarousel
              slug={clinic.slug}
              clinicId={clinic.id}
              className="aspect-video w-full max-w-xl"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}

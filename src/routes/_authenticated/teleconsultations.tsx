import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  Video,
  Plus,
  Copy,
  Calendar as CalendarIcon,
  Link as LinkIcon,
  Zap,
  X,
} from "lucide-react";
import {
  createTeleconsultation,
  listMyTeleconsultations,
  cancelTeleconsultation,
  rescheduleTeleconsultation,
  requestRescheduleByPatient,
} from "@/lib/teleconsultations.functions";
import { useAuth } from "@/lib/auth";
import { PatientPicker } from "@/components/patients/PatientPicker";

export const Route = createFileRoute("/_authenticated/teleconsultations")({
  component: TeleconsultationsPage,
});

type Mode = "instant" | "schedule" | "link";

function TeleconsultationsPage() {
  const { user, isDoctor, isClinicAdmin } = useAuth();
  const navigate = useNavigate();
  const listFn = useServerFn(listMyTeleconsultations);
  const createFn = useServerFn(createTeleconsultation);
  const cancelFn = useServerFn(cancelTeleconsultation);
  const rescheduleFn = useServerFn(rescheduleTeleconsultation);
  const patientReschedFn = useServerFn(requestRescheduleByPatient);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["teleconsultations"],
    queryFn: () => listFn({ data: undefined as never }),
  });

  const canCreate = isDoctor || isClinicAdmin;

  // Create dialog
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("instant");
  const [title, setTitle] = useState("");
  const [patientName, setPatientName] = useState("");
  const [patientEmail, setPatientEmail] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [duration, setDuration] = useState(30);
  const [waitingRoom, setWaitingRoom] = useState(true);
  const [creating, setCreating] = useState(false);

  // Reschedule dialog
  const [reschedId, setReschedId] = useState<string | null>(null);
  const [reschedMode, setReschedMode] = useState<"doctor" | "patient">("doctor");
  const [reschedDate, setReschedDate] = useState("");
  const [reschedTime, setReschedTime] = useState("");
  const [reschedNote, setReschedNote] = useState("");

  const openCreate = (m: Mode) => {
    setMode(m);
    setTitle("");
    setPatientName("");
    setPatientEmail("");
    setScheduledDate("");
    setScheduledTime("");
    setDuration(30);
    setWaitingRoom(true);
    setOpen(true);
  };

  const handleCreate = async () => {
    if (!patientName.trim()) {
      toast.error("Nom du patient requis");
      return;
    }
    if (mode !== "instant" && !patientEmail.trim()) {
      toast.error("Email du patient inscrit requis");
      return;
    }
    let scheduledAt: string | undefined;
    if (mode === "schedule") {
      if (!scheduledDate || !scheduledTime) {
        toast.error("Date et heure requises");
        return;
      }
      scheduledAt = new Date(`${scheduledDate}T${scheduledTime}`).toISOString();
    }
    setCreating(true);
    try {
      const res = await createFn({
        data: {
          patientName: patientName.trim(),
          patientEmail: patientEmail.trim() || undefined,
          title: title.trim() || undefined,
          scheduledAt,
          durationMinutes: duration,
          waitingRoom,
        },
      });
      toast.success(
        mode === "schedule"
          ? "Téléconsultation programmée"
          : mode === "link"
            ? "Lien créé"
            : "Salle créée",
      );
      setOpen(false);
      await refetch();
      if (mode === "instant") {
        navigate({
          to: "/teleconsultation/$id",
          params: { id: res.teleconsultation.id },
        });
      } else if (mode === "link") {
        const url = `${window.location.origin}/j/${res.teleconsultation.share_token}`;
        navigator.clipboard.writeText(url);
        toast.success("Lien copié dans le presse-papier");
      }
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    } finally {
      setCreating(false);
    }
  };

  const copyLink = (tc: any) => {
    const url = tc.share_token
      ? `${window.location.origin}/j/${tc.share_token}`
      : `${window.location.origin}/teleconsultation/${tc.id}`;
    navigator.clipboard.writeText(url);
    toast.success("Lien d'invitation copié");
  };

  const handleCancel = async (id: string) => {
    if (!confirm("Annuler cette téléconsultation ?")) return;
    try {
      await cancelFn({ data: { teleconsultationId: id } });
      toast.success("Annulée");
      await refetch();
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  };

  const submitReschedule = async () => {
    if (!reschedId || !reschedDate || !reschedTime) return;
    const iso = new Date(`${reschedDate}T${reschedTime}`).toISOString();
    try {
      if (reschedMode === "doctor") {
        await rescheduleFn({
          data: { teleconsultationId: reschedId, scheduledAt: iso },
        });
        toast.success("Reprogrammée");
      } else {
        await patientReschedFn({
          data: {
            teleconsultationId: reschedId,
            proposedAt: iso,
            note: reschedNote || undefined,
          },
        });
        toast.success("Demande envoyée au médecin");
      }
      setReschedId(null);
      setReschedNote("");
      await refetch();
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  };

  const grouped = useMemo(() => {
    const items = data?.items ?? [];
    const now = Date.now();
    const upcoming = items.filter(
      (t: any) =>
        t.status === "scheduled" &&
        (!t.scheduled_at || new Date(t.scheduled_at).getTime() > now - 15 * 60 * 1000),
    );
    const live = items.filter((t: any) => t.status === "live" || t.status === "pending");
    const past = items.filter(
      (t: any) => t.status === "ended" || t.status === "cancelled",
    );
    return { upcoming, live, past };
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Téléconsultations</h1>
          <p className="text-sm text-muted-foreground">
            Visioconférences sécurisées avec salle d'attente et calendrier
          </p>
        </div>
        {canCreate && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button data-tour="tc-new">
                <Plus className="h-4 w-4 mr-2" /> Nouvelle réunion
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuItem onClick={() => openCreate("instant")}>
                <Zap className="h-4 w-4 mr-2" />
                Démarrer une réunion instantanée
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openCreate("schedule")}>
                <CalendarIcon className="h-4 w-4 mr-2" />
                Programmer dans le calendrier
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => openCreate("link")}>
                <LinkIcon className="h-4 w-4 mr-2" />
                Obtenir un lien à partager
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : (
        <Tabs defaultValue="upcoming">
          <TabsList data-tour="tc-tabs">
            <TabsTrigger value="upcoming">
              À venir ({grouped.upcoming.length})
            </TabsTrigger>
            <TabsTrigger value="live">
              En cours ({grouped.live.length})
            </TabsTrigger>
            <TabsTrigger value="past">
              Historique ({grouped.past.length})
            </TabsTrigger>
          </TabsList>
          <TabsContent value="upcoming" className="mt-4">
            <TcList
              items={grouped.upcoming}
              onCopy={copyLink}
              onCancel={handleCancel}
              onReschedule={(id) => {
                setReschedId(id);
                setReschedMode(canCreate ? "doctor" : "patient");
                setReschedDate("");
                setReschedTime("");
                setReschedNote("");
              }}
              isDoctor={canCreate}
              emptyText="Aucune téléconsultation programmée."
            />
          </TabsContent>
          <TabsContent value="live" className="mt-4">
            <TcList
              items={grouped.live}
              onCopy={copyLink}
              onCancel={handleCancel}
              isDoctor={canCreate}
              emptyText="Aucune téléconsultation en cours."
            />
          </TabsContent>
          <TabsContent value="past" className="mt-4">
            <TcList
              items={grouped.past}
              onCopy={copyLink}
              isDoctor={canCreate}
              emptyText="Aucun historique."
            />
          </TabsContent>
        </Tabs>
      )}

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {mode === "instant"
                ? "Réunion instantanée"
                : mode === "schedule"
                  ? "Programmer une téléconsultation"
                  : "Lien à partager"}
            </DialogTitle>
            <DialogDescription>
              {mode === "instant"
                ? "Créez une salle et rejoignez-la immédiatement."
                : mode === "schedule"
                  ? "Le patient sera notifié et recevra un rappel."
                  : "Générez un lien à envoyer. Le patient doit être inscrit pour rejoindre."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="title">Sujet (optionnel)</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Suivi post-opératoire"
              />
            </div>
            <div>
              <Label htmlFor="pname">Nom du patient *</Label>
              {user ? (
                <PatientPicker
                  doctorId={user.id}
                  value={{ name: patientName }}
                  onChange={(v) => setPatientName(v.name)}
                />
              ) : (
                <Input
                  id="pname"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="Ex. Mohamed B."
                />
              )}
            </div>
            <div>
              <Label htmlFor="pemail">
                Email du patient {mode === "instant" ? "(optionnel)" : "*"}
              </Label>
              <Input
                id="pemail"
                type="email"
                value={patientEmail}
                onChange={(e) => setPatientEmail(e.target.value)}
                placeholder="patient@example.com"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Le patient doit être inscrit sur la plateforme.
              </p>
            </div>
            {mode === "schedule" && (
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <Label htmlFor="date">Date *</Label>
                  <Input
                    id="date"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                </div>
                <div className="col-span-1">
                  <Label htmlFor="time">Heure *</Label>
                  <Input
                    id="time"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                  />
                </div>
                <div className="col-span-1">
                  <Label htmlFor="duration">Durée (min)</Label>
                  <Input
                    id="duration"
                    type="number"
                    min={5}
                    max={480}
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                  />
                </div>
              </div>
            )}
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <Label className="text-sm">Salle d'attente</Label>
                <p className="text-xs text-muted-foreground">
                  Les patients attendent votre admission
                </p>
              </div>
              <Switch checked={waitingRoom} onCheckedChange={setWaitingRoom} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button onClick={handleCreate} disabled={creating}>
              {mode === "instant"
                ? "Créer et rejoindre"
                : mode === "schedule"
                  ? "Programmer"
                  : "Générer le lien"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reschedule dialog */}
      <Dialog open={!!reschedId} onOpenChange={(o) => !o && setReschedId(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {reschedMode === "doctor" ? "Reprogrammer" : "Demander un autre créneau"}
            </DialogTitle>
            {reschedMode === "patient" && (
              <DialogDescription>
                Votre demande sera envoyée au médecin pour validation.
              </DialogDescription>
            )}
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>Date</Label>
              <Input
                type="date"
                value={reschedDate}
                onChange={(e) => setReschedDate(e.target.value)}
              />
            </div>
            <div>
              <Label>Heure</Label>
              <Input
                type="time"
                value={reschedTime}
                onChange={(e) => setReschedTime(e.target.value)}
              />
            </div>
          </div>
          {reschedMode === "patient" && (
            <div>
              <Label>Motif (optionnel)</Label>
              <Input
                value={reschedNote}
                onChange={(e) => setReschedNote(e.target.value)}
                placeholder="Indisponibilité, urgence…"
                maxLength={500}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setReschedId(null)}>
              Annuler
            </Button>
            <Button
              onClick={submitReschedule}
              disabled={!reschedDate || !reschedTime}
            >
              Confirmer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TcList({
  items,
  onCopy,
  onCancel,
  onReschedule,
  isDoctor,
  emptyText,
}: {
  items: any[];
  onCopy: (tc: any) => void;
  onCancel?: (id: string) => void;
  onReschedule?: (id: string) => void;
  isDoctor: boolean;
  emptyText: string;
}) {
  if (items.length === 0) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-muted-foreground">
          {emptyText}
        </CardContent>
      </Card>
    );
  }
  return (
    <div className="grid gap-3">
      {items.map((tc) => (
        <Card key={tc.id}>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between gap-2 text-base">
              <span className="flex items-center gap-2 min-w-0">
                <Video className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {tc.title || tc.patient_name || "Téléconsultation"}
                </span>
              </span>
              <StatusBadge status={tc.status} />
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between flex-wrap gap-2 text-sm text-muted-foreground">
            <div className="flex flex-col">
              <span>
                {tc.patient_name}
                {tc.patient_email ? ` · ${tc.patient_email}` : ""}
              </span>
              <span className="text-xs">
                {tc.scheduled_at
                  ? `Prévue le ${new Date(tc.scheduled_at).toLocaleString("fr-FR")} (${tc.duration_minutes} min)`
                  : `Créée le ${new Date(tc.created_at).toLocaleString("fr-FR")}`}
              </span>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" onClick={() => onCopy(tc)}>
                <Copy className="h-3 w-3 mr-1" /> Lien
              </Button>
              {onReschedule && tc.status === "scheduled" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onReschedule(tc.id)}
                >
                  <CalendarIcon className="h-3 w-3 mr-1" />
                  {isDoctor ? "Reprogrammer" : "Autre créneau"}
                </Button>
              )}
              {isDoctor && onCancel && tc.status !== "ended" && tc.status !== "cancelled" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onCancel(tc.id)}
                >
                  <X className="h-3 w-3 mr-1" /> Annuler
                </Button>
              )}
              {tc.status !== "ended" && tc.status !== "cancelled" && (
                <Button size="sm" asChild>
                  <Link to="/teleconsultation/$id" params={{ id: tc.id }}>
                    Rejoindre
                  </Link>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: any }> = {
    scheduled: { label: "Programmée", variant: "outline" },
    pending: { label: "En attente", variant: "outline" },
    live: { label: "En direct", variant: "default" },
    ended: { label: "Terminée", variant: "secondary" },
    cancelled: { label: "Annulée", variant: "destructive" },
  };
  const cfg = map[status] ?? { label: status, variant: "outline" };
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

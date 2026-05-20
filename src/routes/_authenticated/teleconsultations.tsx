import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Video, Plus, Copy } from "lucide-react";
import {
  createTeleconsultation,
  listMyTeleconsultations,
} from "@/lib/teleconsultations.functions";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/teleconsultations")({
  component: TeleconsultationsPage,
});

function TeleconsultationsPage() {
  const { isDoctor, isClinicAdmin } = useAuth();
  const navigate = useNavigate();
  const listFn = useServerFn(listMyTeleconsultations);
  const createFn = useServerFn(createTeleconsultation);

  const [open, setOpen] = useState(false);
  const [patientName, setPatientName] = useState("");
  const [creating, setCreating] = useState(false);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["teleconsultations"],
    queryFn: () => listFn({ data: undefined as never }),
  });

  const canCreate = isDoctor || isClinicAdmin;

  const handleCreate = async () => {
    if (!patientName.trim()) return;
    setCreating(true);
    try {
      const res = await createFn({ data: { patientName: patientName.trim() } });
      toast.success("Salle créée");
      setOpen(false);
      setPatientName("");
      navigate({
        to: "/teleconsultation/$id",
        params: { id: res.teleconsultation.id },
      });
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    } finally {
      setCreating(false);
    }
  };

  const copyLink = (id: string) => {
    const url = `${window.location.origin}/teleconsultation/${id}`;
    navigator.clipboard.writeText(url);
    toast.success("Lien copié");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Téléconsultations</h1>
          <p className="text-sm text-muted-foreground">
            Visioconférences sécurisées (LiveKit Cloud)
          </p>
        </div>
        {canCreate && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" /> Nouvelle salle
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Créer une téléconsultation</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <Label htmlFor="pname">Nom du patient</Label>
                <Input
                  id="pname"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="Ex. Mohamed B."
                />
                <p className="text-xs text-muted-foreground">
                  Vous pourrez partager le lien de la salle avec le patient
                  après création.
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={handleCreate}
                  disabled={creating || !patientName.trim()}
                >
                  Créer et rejoindre
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : data?.items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Aucune téléconsultation pour le moment.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {data?.items.map((tc: any) => (
            <Card key={tc.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span className="flex items-center gap-2">
                    <Video className="h-4 w-4" />
                    {tc.patient_name ?? "Patient"}
                  </span>
                  <Badge
                    variant={
                      tc.status === "live"
                        ? "default"
                        : tc.status === "ended"
                          ? "secondary"
                          : "outline"
                    }
                  >
                    {tc.status}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-sm text-muted-foreground">
                <span>
                  Créée le{" "}
                  {new Date(tc.created_at).toLocaleString("fr-FR")}
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => copyLink(tc.id)}
                  >
                    <Copy className="h-3 w-3 mr-1" /> Lien
                  </Button>
                  {tc.status !== "ended" && (
                    <Button size="sm" asChild>
                      <Link
                        to="/teleconsultation/$id"
                        params={{ id: tc.id }}
                      >
                        Rejoindre
                      </Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

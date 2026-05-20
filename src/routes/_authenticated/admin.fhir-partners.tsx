import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Copy, Plus, Power } from "lucide-react";
import {
  listFhirPartners,
  createFhirPartner,
  setFhirPartnerActive,
} from "@/lib/fhir.functions";

export const Route = createFileRoute("/_authenticated/admin/fhir-partners")({
  component: FhirPartnersPage,
});

const ALL_SCOPES = [
  "Patient.read",
  "Encounter.read",
  "MedicationRequest.read",
  "HL7.write",
];

function FhirPartnersPage() {
  const listFn = useServerFn(listFhirPartners);
  const createFn = useServerFn(createFhirPartner);
  const toggleFn = useServerFn(setFhirPartnerActive);

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["Patient.read"]);
  const [newKey, setNewKey] = useState<string | null>(null);

  const { data, refetch, isLoading } = useQuery({
    queryKey: ["fhir-partners"],
    queryFn: () => listFn({ data: undefined as never }),
  });

  const toggleScope = (s: string) =>
    setScopes((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
    );

  const handleCreate = async () => {
    try {
      const res = await createFn({ data: { name: name.trim(), scopes } });
      setNewKey(res.apiKey);
      setName("");
      setScopes(["Patient.read"]);
      refetch();
    } catch (e: any) {
      toast.error(e.message ?? "Erreur");
    }
  };

  const copy = (s: string) => {
    navigator.clipboard.writeText(s);
    toast.success("Copié");
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Partenaires FHIR / HL7</h1>
          <p className="text-sm text-muted-foreground">
            Clés API pour l'interopérabilité (export FHIR R4, ingestion HL7 v2)
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(o) => {
            setOpen(o);
            if (!o) setNewKey(null);
          }}
        >
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" /> Nouveau partenaire
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {newKey ? "Clé API générée" : "Créer un partenaire"}
              </DialogTitle>
            </DialogHeader>
            {newKey ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Copiez cette clé maintenant — elle ne sera plus jamais
                  affichée.
                </p>
                <div className="flex gap-2">
                  <Input value={newKey} readOnly className="font-mono text-xs" />
                  <Button size="icon" variant="outline" onClick={() => copy(newKey)}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
                <DialogFooter>
                  <Button onClick={() => { setOpen(false); setNewKey(null); }}>
                    Fermer
                  </Button>
                </DialogFooter>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <Label htmlFor="pname">Nom du partenaire</Label>
                  <Input
                    id="pname"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex. Hôpital Mustapha"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Scopes</Label>
                  {ALL_SCOPES.map((s) => (
                    <label key={s} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={scopes.includes(s)}
                        onCheckedChange={() => toggleScope(s)}
                      />
                      <span className="font-mono">{s}</span>
                    </label>
                  ))}
                </div>
                <DialogFooter>
                  <Button
                    onClick={handleCreate}
                    disabled={!name.trim() || scopes.length === 0}
                  >
                    Générer la clé
                  </Button>
                </DialogFooter>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <p className="text-muted-foreground">Chargement…</p>
      ) : data?.items.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-muted-foreground">
            Aucun partenaire configuré.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {data?.items.map((p: any) => (
            <Card key={p.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-base">
                  <span>{p.name}</span>
                  <Badge variant={p.active ? "default" : "secondary"}>
                    {p.active ? "actif" : "désactivé"}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="text-muted-foreground">
                  Préfixe :{" "}
                  <span className="font-mono">{p.api_key_prefix}…</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {p.scopes.map((s: string) => (
                    <Badge key={s} variant="outline" className="font-mono">
                      {s}
                    </Badge>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground">
                  Dernière utilisation :{" "}
                  {p.last_used_at
                    ? new Date(p.last_used_at).toLocaleString("fr-FR")
                    : "jamais"}
                </div>
                <div className="pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await toggleFn({
                        data: { id: p.id, active: !p.active },
                      });
                      refetch();
                    }}
                  >
                    <Power className="h-3 w-3 mr-1" />
                    {p.active ? "Désactiver" : "Activer"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Endpoints</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm font-mono">
          <div>GET /api/public/fhir/Patient/&#123;id&#125;</div>
          <div>POST /api/public/hl7/ingest (header X-Doctor-Id requis)</div>
          <div className="text-muted-foreground font-sans text-xs">
            Authentification : <code>Authorization: Bearer fhir_…</code>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

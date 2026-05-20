import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { listResources, upsertResource, archiveResource } from "@/lib/resources.functions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/clinic/resources")({
  component: ResourcesPage,
  head: () => ({ meta: [{ title: "Ressources de la clinique" }] }),
});

function ResourcesPage() {
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [form, setForm] = useState({ kind: "room", name: "", code: "", capacity: 1, color: "#3b82f6" });
  const qc = useQueryClient();
  const list = useServerFn(listResources);
  const upsert = useServerFn(upsertResource);
  const archive = useServerFn(archiveResource);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      const { data } = await supabase.from("clinics").select("id").eq("owner_id", u.user.id).maybeSingle();
      if (data) setClinicId(data.id);
    })();
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ["clinic-resources", clinicId],
    queryFn: () => list({ data: { clinicId: clinicId! } }),
    enabled: !!clinicId,
  });

  async function submit() {
    if (!clinicId || !form.name.trim()) return;
    try {
      await upsert({ data: { clinicId, kind: form.kind as any, name: form.name, code: form.code || null, capacity: form.capacity, color: form.color, active: true } });
      setForm({ kind: "room", name: "", code: "", capacity: 1, color: "#3b82f6" });
      qc.invalidateQueries({ queryKey: ["clinic-resources"] });
      toast.success("Ressource ajoutée");
    } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="container mx-auto py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Ressources (salles & équipements)</h1>
        <p className="text-muted-foreground mt-1">Catalogue des ressources réservables.</p>
      </div>
      {!clinicId && <p className="text-muted-foreground">Aucune clinique trouvée pour votre compte.</p>}
      {clinicId && (
        <>
          <Card>
            <CardHeader><CardTitle>Ajouter une ressource</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-5 gap-3">
              <div><Label>Type</Label>
                <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="room">Salle</SelectItem>
                    <SelectItem value="equipment">Équipement</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Nom</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><Label>Code</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div><Label>Capacité</Label><Input type="number" min={1} value={form.capacity} onChange={(e) => setForm({ ...form, capacity: parseInt(e.target.value) || 1 })} /></div>
              <div><Label>Couleur</Label><Input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></div>
              <div className="md:col-span-5"><Button onClick={submit}>Ajouter</Button></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Catalogue</CardTitle></CardHeader>
            <CardContent>
              {isLoading && <p className="text-muted-foreground">Chargement…</p>}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {(data?.resources ?? []).map((r: any) => (
                  <div key={r.id} className="border rounded-lg p-3 flex items-center justify-between" style={{ borderLeftColor: r.color || undefined, borderLeftWidth: 4 }}>
                    <div>
                      <div className="font-medium">{r.name} {!r.active && <Badge variant="outline">Archivée</Badge>}</div>
                      <div className="text-xs text-muted-foreground">{r.kind === "room" ? "Salle" : "Équipement"} · {r.code || "—"} · cap. {r.capacity}</div>
                    </div>
                    {r.active && (
                      <Button variant="ghost" size="sm" onClick={async () => { await archive({ data: { id: r.id } }); qc.invalidateQueries({ queryKey: ["clinic-resources"] }); }}>Archiver</Button>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

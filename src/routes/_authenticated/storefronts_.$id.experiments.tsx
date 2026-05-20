import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Loader2, ArrowLeft, Plus, Play, Pause, Square, Trophy, Trash2, BarChart3,
} from "lucide-react";
import {
  listExperiments, createExperiment, setExperimentStatus,
  deleteExperiment, getExperimentResults, declareWinner,
} from "@/lib/storefront-experiments.functions";

export const Route = createFileRoute("/_authenticated/storefronts_/$id/experiments")({
  component: ExperimentsPage,
});

type Variant = {
  id: string; key: string; is_control: boolean; overrides: Record<string, unknown>;
  traffic_weight: number;
};
type Experiment = {
  id: string; name: string; hypothesis: string | null;
  status: "draft" | "running" | "paused" | "ended";
  started_at: string | null; ended_at: string | null;
  winner_variant_id: string | null;
  variants: Variant[];
};

const BLOCK_TYPES = [
  { value: "hero_title", label: "Titre du hero", field: "title" },
  { value: "cta_color", label: "Couleur du CTA", field: "ctaColor" },
  { value: "hero_image", label: "Image du hero", field: "heroImage" },
  { value: "price_promo", label: "Prix promo", field: "promoPrice" },
];

function ExperimentsPage() {
  const { id } = useParams({ from: "/_authenticated/storefronts_/$id/experiments" });
  const list = useServerFn(listExperiments);
  const create = useServerFn(createExperiment);
  const setStatus = useServerFn(setExperimentStatus);
  const del = useServerFn(deleteExperiment);
  const getResults = useServerFn(getExperimentResults);
  const declare = useServerFn(declareWinner);

  const [items, setItems] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [resultsOf, setResultsOf] = useState<string | null>(null);
  type ResultRow = { id: string; key: string; visitors: number; purchases: number; rate: number; uplift: number; p_value: number | null };
  const [results, setResults] = useState<ResultRow[] | null>(null);

  const [form, setForm] = useState({
    name: "",
    hypothesis: "",
    blockType: "hero_title",
    valueA: "",
    valueB: "",
    weightA: 50,
  });

  const refresh = () => {
    setLoading(true);
    list({ data: { storefrontId: id } })
      .then((r) => setItems(r.experiments as Experiment[]))
      .finally(() => setLoading(false));
  };

  useEffect(refresh, []);

  const onCreate = async () => {
    if (!form.name || !form.valueB) return toast.error("Nom et variante B requis");
    const block = BLOCK_TYPES.find((b) => b.value === form.blockType)!;
    try {
      await create({
        data: {
          storefrontId: id,
          name: form.name,
          hypothesis: form.hypothesis || undefined,
          variants: [
            {
              key: "A",
              is_control: true,
              overrides: form.valueA ? { [block.field]: form.valueA } : {},
              traffic_weight: form.weightA,
            },
            {
              key: "B",
              is_control: false,
              overrides: { [block.field]: form.valueB },
              traffic_weight: 100 - form.weightA,
            },
          ],
        },
      });
      toast.success("Expérience créée");
      setCreateOpen(false);
      setForm({ name: "", hypothesis: "", blockType: "hero_title", valueA: "", valueB: "", weightA: 50 });
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  };

  const changeStatus = async (expId: string, status: "running" | "paused" | "ended") => {
    await setStatus({ data: { experimentId: expId, status } });
    refresh();
  };

  const onDelete = async (expId: string) => {
    if (!confirm("Supprimer cette expérience ?")) return;
    await del({ data: { experimentId: expId } });
    refresh();
  };

  const openResults = async (expId: string) => {
    setResultsOf(expId);
    setResults(null);
    const r = await getResults({ data: { experimentId: expId } });
    setResults(r.results as ResultRow[]);
  };

  const onDeclareWinner = async (variantId: string) => {
    if (!resultsOf) return;
    await declare({ data: { experimentId: resultsOf, variantId } });
    toast.success("Gagnant désigné, expérience terminée");
    setResultsOf(null);
    refresh();
  };

  return (
    <div className="container mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Expériences A/B</h1>
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <Link to="/storefronts/$id/edit" params={{ id }}>
              <ArrowLeft className="h-4 w-4" /> Retour
            </Link>
          </Button>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4" /> Nouvelle</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nouvelle expérience A/B</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Nom</Label>
                  <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <Label>Hypothèse</Label>
                  <Textarea
                    rows={2}
                    placeholder="Un titre plus émotionnel augmentera la conversion de 15%"
                    value={form.hypothesis}
                    onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
                  />
                </div>
                <div>
                  <Label>Élément à tester</Label>
                  <Select value={form.blockType} onValueChange={(v) => setForm({ ...form, blockType: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {BLOCK_TYPES.map((b) => (
                        <SelectItem key={b.value} value={b.value}>{b.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Variante A (contrôle — laissez vide pour valeur actuelle)</Label>
                  <Input value={form.valueA} onChange={(e) => setForm({ ...form, valueA: e.target.value })} />
                </div>
                <div>
                  <Label>Variante B (alternative)</Label>
                  <Input value={form.valueB} onChange={(e) => setForm({ ...form, valueB: e.target.value })} />
                </div>
                <div>
                  <Label>Trafic A : {form.weightA}% / B : {100 - form.weightA}%</Label>
                  <Input
                    type="range" min={10} max={90} step={5}
                    value={form.weightA}
                    onChange={(e) => setForm({ ...form, weightA: Number(e.target.value) })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={onCreate}>Créer</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {loading && <Loader2 className="h-6 w-6 animate-spin" />}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nom</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Variantes</TableHead>
                <TableHead>Démarrée</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <div className="font-medium">{e.name}</div>
                    {e.hypothesis && (
                      <div className="text-xs text-muted-foreground line-clamp-1">{e.hypothesis}</div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant={e.status === "running" ? "default" : "secondary"}>{e.status}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">
                    {e.variants.map((v) => v.key + (v.is_control ? "*" : "")).join(" / ")}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {e.started_at ? new Date(e.started_at).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    {e.status === "draft" && (
                      <Button size="sm" variant="outline" onClick={() => changeStatus(e.id, "running")}>
                        <Play className="h-3 w-3" />
                      </Button>
                    )}
                    {e.status === "running" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => changeStatus(e.id, "paused")}>
                          <Pause className="h-3 w-3" />
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => changeStatus(e.id, "ended")}>
                          <Square className="h-3 w-3" />
                        </Button>
                      </>
                    )}
                    {e.status === "paused" && (
                      <Button size="sm" variant="outline" onClick={() => changeStatus(e.id, "running")}>
                        <Play className="h-3 w-3" />
                      </Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => openResults(e.id)}>
                      <BarChart3 className="h-3 w-3" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onDelete(e.id)}>
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!loading && items.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                    Aucune expérience. Créez votre première.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!resultsOf} onOpenChange={(o) => !o && setResultsOf(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Résultats de l'expérience</DialogTitle>
          </DialogHeader>
          {!results ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Variante</TableHead>
                  <TableHead>Visiteurs</TableHead>
                  <TableHead>Conv.</TableHead>
                  <TableHead>Taux</TableHead>
                  <TableHead>Uplift</TableHead>
                  <TableHead>p-value</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {results.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.key}</TableCell>
                    <TableCell>{r.visitors}</TableCell>
                    <TableCell>{r.purchases}</TableCell>
                    <TableCell>{(r.rate * 100).toFixed(2)}%</TableCell>
                    <TableCell className={r.uplift > 0 ? "text-emerald-600" : r.uplift < 0 ? "text-destructive" : ""}>
                      {r.uplift !== 0 ? `${(r.uplift * 100).toFixed(1)}%` : "—"}
                    </TableCell>
                    <TableCell>
                      {r.p_value != null
                        ? r.p_value < 0.05
                          ? <Badge variant="default">{r.p_value.toFixed(3)} ★</Badge>
                          : r.p_value.toFixed(3)
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <Button size="sm" variant="outline" onClick={() => onDeclareWinner(r.id)}>
                        <Trophy className="h-3 w-3" /> Gagnant
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

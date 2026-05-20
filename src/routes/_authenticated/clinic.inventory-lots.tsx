import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import { addLot, consumeLot, adjustLot, listLots, listMovements, scanExpiry } from "@/lib/inventory-lots.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Minus, RefreshCcw, Scan, AlertTriangle } from "lucide-react";

export const Route = createFileRoute("/_authenticated/clinic/inventory-lots")({
  component: LotsPage,
});

function LotsPage() {
  const { user } = useAuth();
  const fnAdd = useServerFn(addLot);
  const fnConsume = useServerFn(consumeLot);
  const fnAdjust = useServerFn(adjustLot);
  const fnLots = useServerFn(listLots);
  const fnMov = useServerFn(listMovements);
  const fnScan = useServerFn(scanExpiry);

  const [clinics, setClinics] = useState<any[]>([]);
  const [clinicId, setClinicId] = useState("");
  const [items, setItems] = useState<any[]>([]);
  const [itemId, setItemId] = useState<string>("");
  const [lots, setLots] = useState<any[]>([]);
  const [moves, setMoves] = useState<any[]>([]);
  const [openAdd, setOpenAdd] = useState(false);
  const [openOut, setOpenOut] = useState(false);
  const [addForm, setAddForm] = useState({ lot_number: "", expiry_date: "", quantity: 1, unit_cost: 0, notes: "" });
  const [outQty, setOutQty] = useState(1);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("clinic_members").select("clinic_id, clinics(id, name)").eq("user_id", user.id);
      const list = (data ?? []).map((m: any) => m.clinics).filter(Boolean);
      setClinics(list);
      if (list[0]) setClinicId(list[0].id);
    })();
  }, [user]);

  useEffect(() => {
    if (!clinicId) return;
    (async () => {
      const { data } = await supabase.from("clinic_inventory").select("id, name, unit, quantity, min_quantity").eq("clinic_id", clinicId).eq("active", true).order("name");
      setItems(data ?? []);
    })();
  }, [clinicId]);

  const reload = async () => {
    if (!clinicId) return;
    const args = { clinic_id: clinicId, inventory_id: itemId || undefined };
    setLots(await fnLots({ data: args }));
    setMoves(await fnMov({ data: { ...args, limit: 100 } }));
  };
  useEffect(() => { reload(); }, [clinicId, itemId]);

  const doAdd = async () => {
    if (!itemId) { toast.error("Sélectionnez un article"); return; }
    try {
      await fnAdd({ data: { inventory_id: itemId, clinic_id: clinicId, ...addForm, expiry_date: addForm.expiry_date || null } });
      toast.success("Lot reçu");
      setOpenAdd(false); setAddForm({ lot_number: "", expiry_date: "", quantity: 1, unit_cost: 0, notes: "" });
      reload();
    } catch (e: any) { toast.error(e.message); }
  };

  const doConsume = async () => {
    if (!itemId) return;
    try {
      await fnConsume({ data: { inventory_id: itemId, clinic_id: clinicId, quantity: outQty, reason: "Sortie manuelle" } });
      toast.success("Sortie enregistrée (FIFO par péremption)");
      setOpenOut(false); reload();
    } catch (e: any) { toast.error(e.message); }
  };

  const expiringBadge = (d: string | null) => {
    if (!d) return null;
    const days = Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
    if (days < 0) return <Badge variant="destructive">Périmé</Badge>;
    if (days <= 30) return <Badge className="bg-orange-500">{days}j</Badge>;
    return <span className="text-xs text-muted-foreground">{days}j</span>;
  };

  return (
    <div className="container mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Lots & traçabilité</h1>
          <p className="text-sm text-muted-foreground">Suivi par lot, péremption FIFO et historique des mouvements</p>
        </div>
        <div className="flex gap-2 items-center">
          <Select value={clinicId} onValueChange={setClinicId}>
            <SelectTrigger className="w-[200px]"><SelectValue /></SelectTrigger>
            <SelectContent>{clinics.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={itemId || "all"} onValueChange={(v) => setItemId(v === "all" ? "" : v)}>
            <SelectTrigger className="w-[240px]"><SelectValue placeholder="Article" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les articles</SelectItem>
              {items.map((i) => <SelectItem key={i.id} value={i.id}>{i.name} ({i.quantity} {i.unit})</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={async () => { const r = await fnScan(); toast.success(`${r.generated} alerte(s) générée(s)`); reload(); }}><Scan className="h-4 w-4 mr-1"/>Scan péremption</Button>
          <Button variant="outline" onClick={reload}><RefreshCcw className="h-4 w-4"/></Button>
          <Dialog open={openAdd} onOpenChange={setOpenAdd}>
            <DialogTrigger asChild><Button disabled={!itemId}><Plus className="h-4 w-4 mr-1"/>Réception lot</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Réception d'un nouveau lot</DialogTitle></DialogHeader>
              <div className="space-y-3">
                <div><Label>N° de lot</Label><Input value={addForm.lot_number} onChange={(e) => setAddForm({...addForm, lot_number: e.target.value})}/></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Péremption</Label><Input type="date" value={addForm.expiry_date} onChange={(e) => setAddForm({...addForm, expiry_date: e.target.value})}/></div>
                  <div><Label>Quantité</Label><Input type="number" min={0.01} step="0.01" value={addForm.quantity} onChange={(e) => setAddForm({...addForm, quantity: Number(e.target.value)})}/></div>
                </div>
                <div><Label>Coût unitaire</Label><Input type="number" min={0} step="0.01" value={addForm.unit_cost} onChange={(e) => setAddForm({...addForm, unit_cost: Number(e.target.value)})}/></div>
                <div><Label>Notes</Label><Input value={addForm.notes} onChange={(e) => setAddForm({...addForm, notes: e.target.value})}/></div>
              </div>
              <DialogFooter><Button onClick={doAdd}>Enregistrer</Button></DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={openOut} onOpenChange={setOpenOut}>
            <DialogTrigger asChild><Button variant="outline" disabled={!itemId}><Minus className="h-4 w-4 mr-1"/>Sortie</Button></DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Sortie de stock (FIFO)</DialogTitle></DialogHeader>
              <div><Label>Quantité</Label><Input type="number" min={0.01} step="0.01" value={outQty} onChange={(e) => setOutQty(Number(e.target.value))}/></div>
              <DialogFooter><Button onClick={doConsume}>Confirmer</Button></DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="lots">
        <TabsList><TabsTrigger value="lots">Lots</TabsTrigger><TabsTrigger value="mov">Mouvements</TabsTrigger></TabsList>
        <TabsContent value="lots">
          <Card><CardContent className="p-0">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Article</TableHead><TableHead>N° lot</TableHead><TableHead>Péremption</TableHead><TableHead>Quantité</TableHead><TableHead>Coût</TableHead><TableHead>Fournisseur</TableHead><TableHead>Reçu le</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {lots.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell>{l.clinic_inventory?.name}</TableCell>
                    <TableCell className="font-mono">{l.lot_number}</TableCell>
                    <TableCell className="flex items-center gap-2">{l.expiry_date ?? "—"} {expiringBadge(l.expiry_date)}</TableCell>
                    <TableCell>{l.quantity} {l.clinic_inventory?.unit}</TableCell>
                    <TableCell>{l.unit_cost} {l.currency}</TableCell>
                    <TableCell>{l.suppliers?.name ?? "—"}</TableCell>
                    <TableCell>{new Date(l.received_at).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
                {!lots.length && <TableRow><TableCell colSpan={7} className="p-4 text-center text-muted-foreground">Aucun lot</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>
        <TabsContent value="mov">
          <Card><CardContent className="p-0">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Date</TableHead><TableHead>Article</TableHead><TableHead>Lot</TableHead><TableHead>Type</TableHead><TableHead>Qté</TableHead><TableHead>Motif</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {moves.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{new Date(m.created_at).toLocaleString()}</TableCell>
                    <TableCell>{m.clinic_inventory?.name}</TableCell>
                    <TableCell className="font-mono">{m.inventory_lots?.lot_number ?? "—"}</TableCell>
                    <TableCell><Badge variant={m.movement_type === "in" ? "default" : m.movement_type === "out" ? "secondary" : "outline"}>{m.movement_type}</Badge></TableCell>
                    <TableCell>{m.quantity}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{m.reason ?? "—"}</TableCell>
                  </TableRow>
                ))}
                {!moves.length && <TableRow><TableCell colSpan={6} className="p-4 text-center text-muted-foreground">Aucun mouvement</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent></Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

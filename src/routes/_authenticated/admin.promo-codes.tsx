import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Plus, Loader2, Trash2 } from "lucide-react";
import {
  listPromoCodes, upsertPromoCode, togglePromoCode, deletePromoCode,
} from "@/lib/promo.functions";

export const Route = createFileRoute("/_authenticated/admin/promo-codes")({
  component: PromoCodesAdmin,
});

type Promo = {
  id: string; code: string; description: string | null;
  discount_type: "percent" | "fixed"; discount_value: number; currency: string | null;
  min_subtotal_cents: number; max_discount_cents: number | null;
  valid_from: string | null; valid_until: string | null;
  usage_limit_total: number | null; usage_limit_per_user: number; times_used: number;
  scope: "global" | "supplier" | "storefront" | "product"; active: boolean;
};

const blank = {
  code: "",
  description: "",
  discount_type: "percent" as "percent" | "fixed",
  discount_value: 10,
  currency: "DZD",
  min_subtotal_cents: 0,
  max_discount_cents: null as number | null,
  usage_limit_total: null as number | null,
  usage_limit_per_user: 1,
  scope: "global" as "global" | "supplier" | "storefront" | "product",
  active: true,
};

function PromoCodesAdmin() {
  const list = useServerFn(listPromoCodes);
  const upsert = useServerFn(upsertPromoCode);
  const toggle = useServerFn(togglePromoCode);
  const del = useServerFn(deletePromoCode);

  const [items, setItems] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);

  const refresh = () => {
    setLoading(true);
    list({})
      .then((r) => setItems(r.promos as Promo[]))
      .finally(() => setLoading(false));
  };

  useEffect(refresh, []);

  const onSave = async () => {
    if (!form.code || form.discount_value <= 0) return toast.error("Code et valeur requis");
    try {
      await upsert({
        data: {
          ...form,
          stackable: false,
          product_ids: [],
        },
      });
      toast.success("Code enregistré");
      setOpen(false);
      setForm(blank);
      refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    }
  };

  return (
    <div className="container mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Codes promo</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4" /> Nouveau</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nouveau code promo</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Code (sera mis en majuscules)</Label>
                <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
              </div>
              <div>
                <Label>Description</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Type</Label>
                  <Select
                    value={form.discount_type}
                    onValueChange={(v) => setForm({ ...form, discount_type: v as "percent" | "fixed" })}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percent">Pourcentage</SelectItem>
                      <SelectItem value="fixed">Montant fixe (centimes)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Valeur</Label>
                  <Input
                    type="number"
                    value={form.discount_value}
                    onChange={(e) => setForm({ ...form, discount_value: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Min. panier (centimes)</Label>
                  <Input
                    type="number"
                    value={form.min_subtotal_cents}
                    onChange={(e) => setForm({ ...form, min_subtotal_cents: Number(e.target.value) || 0 })}
                  />
                </div>
                <div>
                  <Label>Usage max (total)</Label>
                  <Input
                    type="number"
                    value={form.usage_limit_total ?? ""}
                    onChange={(e) => setForm({ ...form, usage_limit_total: e.target.value ? Number(e.target.value) : null })}
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <Label>Actif</Label>
                <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} />
              </div>
            </div>
            <DialogFooter>
              <Button onClick={onSave}>Créer</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-8 text-center"><Loader2 className="mx-auto h-6 w-6 animate-spin" /></div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Code</TableHead>
                  <TableHead>Réduction</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Utilisations</TableHead>
                  <TableHead>Actif</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono font-medium">{p.code}</TableCell>
                    <TableCell>
                      {p.discount_type === "percent"
                        ? `${p.discount_value}%`
                        : `${(p.discount_value / 100).toFixed(2)} ${p.currency ?? ""}`}
                    </TableCell>
                    <TableCell><Badge variant="outline" className="text-xs">{p.scope}</Badge></TableCell>
                    <TableCell>{p.times_used}{p.usage_limit_total ? ` / ${p.usage_limit_total}` : ""}</TableCell>
                    <TableCell>
                      <Switch
                        checked={p.active}
                        onCheckedChange={async (v) => {
                          await toggle({ data: { id: p.id, active: v } });
                          refresh();
                        }}
                      />
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm" variant="ghost"
                        onClick={async () => {
                          if (!confirm("Supprimer ?")) return;
                          await del({ data: { id: p.id } });
                          refresh();
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
                {items.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      Aucun code promo.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

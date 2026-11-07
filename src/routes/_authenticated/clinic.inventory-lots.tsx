import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import {
  addLot,
  consumeLot,
  adjustLot,
  listLots,
  listMovements,
  scanExpiry,
} from "@/lib/inventory-lots.functions";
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
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Minus, RefreshCcw, Scan, AlertTriangle } from "lucide-react";
import { useI18n, fmt, errorText } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";
import { formatDate, formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/clinic/inventory-lots")({
  component: LotsPage,
});

function LotsPage() {
  const { t, lang } = useI18n();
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
  const [addForm, setAddForm] = useState({
    lot_number: "",
    expiry_date: "",
    quantity: 1,
    unit_cost: 0,
    notes: "",
  });
  const [outQty, setOutQty] = useState(1);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("clinic_members")
        .select("clinic_id, clinics(id, name)")
        .eq("user_id", user.id);
      const list = (data ?? []).map((m) => m.clinics).filter(Boolean);
      setClinics(list);
      if (list[0]) setClinicId(list[0].id);
    })();
  }, [user]);

  useEffect(() => {
    if (!clinicId) return;
    (async () => {
      const { data } = await supabase
        .from("clinic_inventory")
        .select("id, name, unit, quantity, min_quantity")
        .eq("clinic_id", clinicId)
        .eq("active", true)
        .order("name");
      setItems(data ?? []);
    })();
  }, [clinicId]);

  const reload = async () => {
    if (!clinicId) return;
    const args = { clinic_id: clinicId, inventory_id: itemId || undefined };
    setLots(await fnLots({ data: args }));
    setMoves(await fnMov({ data: { ...args, limit: 100 } }));
  };
  useEffect(() => {
    reload();
  }, [clinicId, itemId]);

  const doAdd = async () => {
    if (!itemId) {
      toast.error(t("lot_select_item"));
      return;
    }
    try {
      await fnAdd({
        data: {
          inventory_id: itemId,
          clinic_id: clinicId,
          ...addForm,
          expiry_date: addForm.expiry_date || null,
        },
      });
      toast.success(t("lot_received"));
      setOpenAdd(false);
      setAddForm({ lot_number: "", expiry_date: "", quantity: 1, unit_cost: 0, notes: "" });
      reload();
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  const doConsume = async () => {
    if (!itemId) return;
    try {
      await fnConsume({
        data: {
          inventory_id: itemId,
          clinic_id: clinicId,
          quantity: outQty,
          reason: t("lot_manual_out"),
        },
      });
      toast.success(t("lot_out_saved"));
      setOpenOut(false);
      reload();
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  const expiringBadge = (d: string | null) => {
    if (!d) return null;
    const days = Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);
    if (days < 0) return <Badge variant="destructive">{t("lot_expired")}</Badge>;
    if (days <= 30) return <Badge className="bg-warning">{days}j</Badge>;
    return <span className="text-xs text-muted-foreground">{days}j</span>;
  };

  return (
    <div className="container mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("nav_inventory_lots")}</h1>
          <p className="text-sm text-muted-foreground">{t("lot_subtitle")}</p>
        </div>
        <div className="flex gap-2 items-center">
          <Select value={clinicId} onValueChange={setClinicId}>
            <SelectTrigger aria-label={t("common_clinic")} className="w-[200px]">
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
          <Select value={itemId || "all"} onValueChange={(v) => setItemId(v === "all" ? "" : v)}>
            <SelectTrigger aria-label={t("rfq_item")} className="w-[240px]">
              <SelectValue placeholder={t("rfq_item")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("lot_all_items")}</SelectItem>
              {items.map((i) => (
                <SelectItem key={i.id} value={i.id}>
                  {i.name} ({i.quantity} {i.unit})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            onClick={async () => {
              const r = await fnScan();
              toast.success(fmt(t("lot_alerts_generated"), { n: r.generated }));
              reload();
            }}
          >
            <Scan className="h-4 w-4 me-1" />
            {t("lot_scan")}
          </Button>
          <Button variant="outline" onClick={reload} aria-label={t("common_refresh")}>
            <RefreshCcw className="h-4 w-4" />
          </Button>
          <Dialog open={openAdd} onOpenChange={setOpenAdd}>
            <DialogTrigger asChild>
              <Button disabled={!itemId}>
                <Plus className="h-4 w-4 me-1" />
                {t("lot_receive")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("lot_receive_title")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t("lot_number")}</Label>
                  <Input
                    aria-label={t("lot_number")}
                    value={addForm.lot_number}
                    onChange={(e) => setAddForm({ ...addForm, lot_number: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t("lot_expiry")}</Label>
                    <Input
                      aria-label={t("lot_expiry")}
                      type="date"
                      value={addForm.expiry_date}
                      onChange={(e) => setAddForm({ ...addForm, expiry_date: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>{t("quantity")}</Label>
                    <Input
                      aria-label={t("quantity")}
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={addForm.quantity}
                      onChange={(e) => setAddForm({ ...addForm, quantity: Number(e.target.value) })}
                    />
                  </div>
                </div>
                <div>
                  <Label>{t("lot_unit_cost")}</Label>
                  <Input
                    aria-label={t("lot_unit_cost")}
                    type="number"
                    min={0}
                    step="0.01"
                    value={addForm.unit_cost}
                    onChange={(e) => setAddForm({ ...addForm, unit_cost: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("notes")}</Label>
                  <Input
                    aria-label={t("notes")}
                    value={addForm.notes}
                    onChange={(e) => setAddForm({ ...addForm, notes: e.target.value })}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={doAdd}>{t("save")}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog open={openOut} onOpenChange={setOpenOut}>
            <DialogTrigger asChild>
              <Button variant="outline" disabled={!itemId}>
                <Minus className="h-4 w-4 me-1" />
                {t("lot_out")}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t("lot_out_title")}</DialogTitle>
              </DialogHeader>
              <div>
                <Label>{t("quantity")}</Label>
                <Input
                  aria-label={t("quantity")}
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={outQty}
                  onChange={(e) => setOutQty(Number(e.target.value))}
                />
              </div>
              <DialogFooter>
                <Button onClick={doConsume}>{t("common_confirm")}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="lots">
        <TabsList>
          <TabsTrigger value="lots">{t("lot_lots")}</TabsTrigger>
          <TabsTrigger value="mov">{t("lot_movements")}</TabsTrigger>
        </TabsList>
        <TabsContent value="lots">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("rfq_item")}</TableHead>
                    <TableHead>{t("lot_number_short")}</TableHead>
                    <TableHead>{t("lot_expiry")}</TableHead>
                    <TableHead>{t("quantity")}</TableHead>
                    <TableHead>{t("lot_cost")}</TableHead>
                    <TableHead>{t("supplier")}</TableHead>
                    <TableHead>{t("lot_received_on")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lots.map((l) => (
                    <TableRow key={l.id}>
                      <TableCell>{l.clinic_inventory?.name}</TableCell>
                      <TableCell className="font-mono">{l.lot_number}</TableCell>
                      <TableCell className="flex items-center gap-2">
                        {l.expiry_date ?? "—"} {expiringBadge(l.expiry_date)}
                      </TableCell>
                      <TableCell>
                        {l.quantity} {l.clinic_inventory?.unit}
                      </TableCell>
                      <TableCell>
                        {l.unit_cost} {l.currency}
                      </TableCell>
                      <TableCell>{l.suppliers?.name ?? "—"}</TableCell>
                      <TableCell>{formatDate(l.received_at, lang)}</TableCell>
                    </TableRow>
                  ))}
                  {!lots.length && (
                    <TableRow>
                      <TableCell colSpan={7} className="p-4 text-center text-muted-foreground">
                        {t("lot_none")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="mov">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("date")}</TableHead>
                    <TableHead>{t("rfq_item")}</TableHead>
                    <TableHead>{t("lot_lot")}</TableHead>
                    <TableHead>{t("type")}</TableHead>
                    <TableHead>{t("rfq_qty")}</TableHead>
                    <TableHead>{t("dash_reason")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {moves.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{formatDateTime(m.created_at, lang)}</TableCell>
                      <TableCell>{m.clinic_inventory?.name}</TableCell>
                      <TableCell className="font-mono">
                        {m.inventory_lots?.lot_number ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            m.movement_type === "in"
                              ? "default"
                              : m.movement_type === "out"
                                ? "secondary"
                                : "outline"
                          }
                        >
                          {codeLabel(t, "lot_move_", m.movement_type)}
                        </Badge>
                      </TableCell>
                      <TableCell>{m.quantity}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {m.reason ?? "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                  {!moves.length && (
                    <TableRow>
                      <TableCell colSpan={6} className="p-4 text-center text-muted-foreground">
                        {t("lot_no_movement")}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

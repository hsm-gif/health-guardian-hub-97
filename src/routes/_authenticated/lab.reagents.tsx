import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDownUp, Boxes, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { LabPicker } from "@/components/lab/LabPicker";
import { useMyLabs } from "@/hooks/use-my-labs";
import { supabase } from "@/integrations/supabase/client";
import { fmt, useI18n } from "@/lib/i18n";
import { formatDate, formatDateTime } from "@/lib/format";
import {
  available,
  daysUntil,
  lotToUse,
  stockAlerts,
  type Reagent,
  type ReagentLot,
} from "@/lib/lab/stock";

export const Route = createFileRoute("/_authenticated/lab/reagents")({
  component: ReagentsPage,
});

type ReagentRow = Reagent & {
  reference: string | null;
  supplier: string | null;
  unit: string;
  storage: string | null;
};
type Movement = {
  id: string;
  lot_id: string;
  kind: "in" | "out" | "adjust" | "discard";
  quantity: number;
  reason: string | null;
  created_at: string;
};
type ReagentForm = {
  id?: string;
  name: string;
  reference: string;
  supplier: string;
  unit: string;
  min_stock: string;
  storage: string;
  active: boolean;
};
type MoveForm = { lot: ReagentLot; kind: Movement["kind"]; quantity: string; reason: string };

const KINDS: Movement["kind"][] = ["in", "out", "adjust", "discard"];
const num = (s: string) => Number(s.replace(",", "."));
const today = () => new Date().toISOString().slice(0, 10);

function ReagentsPage() {
  const { t, lang } = useI18n();
  const qc = useQueryClient();
  const { labs, current, setCurrent, isLoading: labsLoading } = useMyLabs();
  const labId = current?.id;
  const [selected, setSelected] = useState<string | null>(null);
  const [form, setForm] = useState<ReagentForm | null>(null);
  const [lotForm, setLotForm] = useState<{
    lot: string;
    expires_on: string;
    quantity: string;
  } | null>(null);
  const [move, setMove] = useState<MoveForm | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["lab-reagents", labId],
    enabled: !!labId,
    queryFn: async () => {
      const [{ data: reagents }, { data: lots }] = await Promise.all([
        supabase.from("lab_reagents").select("*").eq("clinic_id", labId!).order("name"),
        supabase
          .from("lab_reagent_lots")
          .select("id,reagent_id,lot,expires_on,quantity,opened_on")
          .eq("clinic_id", labId!)
          .order("expires_on", { ascending: true, nullsFirst: false }),
      ]);
      return {
        reagents: (reagents ?? []) as ReagentRow[],
        lots: (lots ?? []) as (ReagentLot & { opened_on: string | null })[],
      };
    },
  });
  const reagents = data?.reagents ?? [];
  const lots = data?.lots ?? [];
  const reagent = reagents.find((r) => r.id === selected) ?? reagents[0] ?? null;
  const myLots = reagent ? lots.filter((l) => l.reagent_id === reagent.id) : [];

  const { data: movements = [] } = useQuery({
    queryKey: ["lab-reagent-moves", reagent?.id, myLots.length],
    enabled: myLots.length > 0,
    queryFn: async (): Promise<Movement[]> => {
      const { data } = await supabase
        .from("lab_reagent_movements")
        .select("id,lot_id,kind,quantity,reason,created_at")
        .in(
          "lot_id",
          myLots.map((l) => l.id),
        )
        .order("created_at", { ascending: false })
        .limit(30);
      return (data ?? []) as Movement[];
    },
  });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["lab-reagents", labId] });
    qc.invalidateQueries({ queryKey: ["lab-reagent-moves"] });
  };
  const fail = (message?: string) =>
    toast.error(t(/lab_err_\w+/.exec(message ?? "")?.[0] ?? "lis_test_save_error"));

  const day = today();
  const alerts = stockAlerts(reagents, lots, day);
  const nameOf = (id: string) => reagents.find((r) => r.id === id)?.name ?? "";

  const saveReagent = async () => {
    if (!form || !labId) return;
    const min = num(form.min_stock || "0");
    if (!form.name.trim() || !form.unit.trim() || !Number.isFinite(min) || min < 0) {
      toast.error(t("rg_required"));
      return;
    }
    const row = {
      clinic_id: labId,
      name: form.name.trim(),
      reference: form.reference.trim() || null,
      supplier: form.supplier.trim() || null,
      unit: form.unit.trim(),
      min_stock: min,
      storage: form.storage.trim() || null,
      active: form.active,
    };
    const { data: saved, error } = form.id
      ? await supabase.from("lab_reagents").update(row).eq("id", form.id).select("id").single()
      : await supabase.from("lab_reagents").insert(row).select("id").single();
    if (error) return fail(error.message);
    setSelected(saved?.id ?? null);
    setForm(null);
    refresh();
  };

  const saveLot = async () => {
    if (!lotForm || !reagent || !labId) return;
    const qty = num(lotForm.quantity || "0");
    if (!lotForm.lot.trim() || !Number.isFinite(qty) || qty < 0) {
      toast.error(t("rg_lot_required"));
      return;
    }
    const { data: lot, error } = await supabase
      .from("lab_reagent_lots")
      .insert({
        reagent_id: reagent.id,
        clinic_id: labId,
        lot: lotForm.lot.trim(),
        expires_on: lotForm.expires_on || null,
      })
      .select("id")
      .single();
    if (error || !lot)
      return error?.code === "23505" ? toast.error(t("rg_lot_taken")) : fail(error?.message);
    // The received quantity enters through a movement, like any other change.
    if (qty > 0) {
      const { error: e2 } = await supabase
        .from("lab_reagent_movements")
        .insert({ lot_id: lot.id, clinic_id: labId, kind: "in", quantity: qty });
      if (e2) fail(e2.message);
    }
    setLotForm(null);
    refresh();
  };

  const saveMove = async () => {
    if (!move || !labId) return;
    const qty = num(move.quantity);
    const needsReason = move.kind === "adjust" || move.kind === "discard";
    if (!Number.isFinite(qty) || qty === 0 || (move.kind !== "adjust" && qty < 0)) {
      toast.error(t("rg_qty_invalid"));
      return;
    }
    if (needsReason && move.reason.trim().length < 3) {
      toast.error(t("rg_reason_required"));
      return;
    }
    const { error } = await supabase.from("lab_reagent_movements").insert({
      lot_id: move.lot.id,
      clinic_id: labId,
      kind: move.kind,
      quantity: qty,
      reason: move.reason.trim() || null,
    });
    if (error) return fail(error.message);
    setMove(null);
    refresh();
  };

  const alertText = (a: (typeof alerts)[number]) =>
    a.kind === "low"
      ? fmt(t("rg_alert_low"), { name: nameOf(a.reagentId), qty: a.available, min: a.min })
      : a.kind === "expired"
        ? fmt(t("rg_alert_expired"), { name: nameOf(a.reagentId), lot: a.lot, qty: a.quantity })
        : fmt(t("rg_alert_expiring"), { name: nameOf(a.reagentId), lot: a.lot, days: a.days });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Boxes className="size-6 text-primary" /> {t("nav_lab_reagents")}
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{t("rg_page_desc")}</p>
        </div>
        {current && (
          <Button
            onClick={() =>
              setForm({
                name: "",
                reference: "",
                supplier: "",
                unit: "",
                min_stock: "",
                storage: "",
                active: true,
              })
            }
          >
            <Plus className="size-4" /> {t("rg_new")}
          </Button>
        )}
      </div>

      <LabPicker labs={labs} current={current} onChange={setCurrent} />

      {labsLoading || isLoading ? (
        <Loader2 className="mx-auto size-6 animate-spin text-muted-foreground" />
      ) : !current ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            {t("lis_no_lab")}
          </CardContent>
        </Card>
      ) : (
        <>
          {alerts.length > 0 && (
            <Card className="border-destructive/50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <AlertTriangle className="size-4 text-destructive" /> {t("rg_alerts")}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-1 ps-5 text-sm">
                  {alerts.map((a, i) => (
                    <li key={i}>{alertText(a)}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          {reagents.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                {t("rg_empty")}
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
              <ul className="space-y-2" aria-label={t("nav_lab_reagents")}>
                {reagents.map((r) => {
                  const qty = available(
                    lots.filter((l) => l.reagent_id === r.id),
                    day,
                  );
                  const low = Number(r.min_stock) > 0 && qty <= Number(r.min_stock);
                  return (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => setSelected(r.id)}
                        aria-current={reagent?.id === r.id}
                        className={`w-full rounded-lg border p-3 text-start ${reagent?.id === r.id ? "border-primary bg-primary/5" : "hover:bg-muted"} ${r.active ? "" : "opacity-60"}`}
                      >
                        <div className="font-medium">{r.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {qty} {r.unit} {low && <Badge variant="destructive">{t("rg_low")}</Badge>}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {reagent && (
                <Card>
                  <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-lg">{reagent.name}</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {[reagent.reference, reagent.supplier, reagent.storage]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setForm({
                            id: reagent.id,
                            name: reagent.name,
                            reference: reagent.reference ?? "",
                            supplier: reagent.supplier ?? "",
                            unit: reagent.unit,
                            min_stock: String(reagent.min_stock),
                            storage: reagent.storage ?? "",
                            active: reagent.active,
                          })
                        }
                      >
                        {t("edit")}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setLotForm({ lot: "", expires_on: "", quantity: "" })}
                      >
                        <Plus className="size-4" /> {t("rg_lot_new")}
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {myLots.length === 0 ? (
                      <p className="text-sm text-muted-foreground">{t("rg_no_lots")}</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t("qc_lot")}</TableHead>
                              <TableHead>{t("qc_expires")}</TableHead>
                              <TableHead>{t("rg_quantity")}</TableHead>
                              <TableHead className="text-end">{t("common_actions")}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {myLots.map((l) => {
                              const days = l.expires_on ? daysUntil(l.expires_on, day) : null;
                              return (
                                <TableRow key={l.id}>
                                  <TableCell className="font-mono text-xs">
                                    {l.lot}{" "}
                                    {lotToUse(myLots, day)?.id === l.id && (
                                      <Badge variant="secondary">{t("rg_use_first")}</Badge>
                                    )}
                                  </TableCell>
                                  <TableCell>
                                    {l.expires_on ? formatDate(l.expires_on, lang) : "—"}{" "}
                                    {days !== null && days < 0 && (
                                      <Badge variant="destructive">{t("qc_expired")}</Badge>
                                    )}
                                  </TableCell>
                                  <TableCell dir="ltr" className="text-start">
                                    {Number(l.quantity)} {reagent.unit}
                                  </TableCell>
                                  <TableCell className="text-end">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() =>
                                        setMove({ lot: l, kind: "out", quantity: "", reason: "" })
                                      }
                                    >
                                      <ArrowDownUp className="size-4" /> {t("rg_move")}
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                    {movements.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-sm font-medium">{t("rg_history")}</p>
                        <ul className="divide-y text-sm">
                          {movements.map((m) => (
                            <li key={m.id} className="flex flex-wrap justify-between gap-2 py-1">
                              <span>
                                {t(`rg_kind_${m.kind}`)} ·{" "}
                                <span className="font-mono text-xs">
                                  {myLots.find((l) => l.id === m.lot_id)?.lot}
                                </span>
                                {m.reason && (
                                  <span className="text-muted-foreground"> — {m.reason}</span>
                                )}
                              </span>
                              <span className="text-muted-foreground">
                                <span dir="ltr">
                                  {m.kind === "in" || (m.kind === "adjust" && m.quantity > 0)
                                    ? "+"
                                    : m.kind === "adjust"
                                      ? ""
                                      : "−"}
                                  {Math.abs(Number(m.quantity))}
                                </span>{" "}
                                · {formatDateTime(m.created_at, lang)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </>
      )}

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{form?.id ? t("rg_edit") : t("rg_new")}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["name", "rg_name"],
                  ["reference", "rg_reference"],
                  ["supplier", "rg_supplier"],
                  ["unit", "rg_unit"],
                  ["min_stock", "rg_min_stock"],
                  ["storage", "rg_storage"],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="space-y-1">
                  <Label htmlFor={`rg-${key}`}>{t(label)}</Label>
                  <Input
                    id={`rg-${key}`}
                    value={form[key]}
                    inputMode={key === "min_stock" ? "decimal" : undefined}
                    onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  />
                </div>
              ))}
              <div className="space-y-1">
                <Label htmlFor="rg-active">{t("lis_active")}</Label>
                <Select
                  value={form.active ? "yes" : "no"}
                  onValueChange={(v) => setForm({ ...form, active: v === "yes" })}
                >
                  <SelectTrigger id="rg-active">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="yes">{t("lis_yes")}</SelectItem>
                    <SelectItem value="no">{t("lis_no")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={saveReagent}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!lotForm} onOpenChange={(o) => !o && setLotForm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("rg_lot_new")}</DialogTitle>
          </DialogHeader>
          {lotForm && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="lot-lot">{t("qc_lot")}</Label>
                <Input
                  id="lot-lot"
                  dir="ltr"
                  value={lotForm.lot}
                  onChange={(e) => setLotForm({ ...lotForm, lot: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lot-exp">{t("qc_expires")}</Label>
                <Input
                  id="lot-exp"
                  type="date"
                  value={lotForm.expires_on}
                  onChange={(e) => setLotForm({ ...lotForm, expires_on: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lot-qty">{t("rg_received_qty")}</Label>
                <Input
                  id="lot-qty"
                  dir="ltr"
                  inputMode="decimal"
                  value={lotForm.quantity}
                  onChange={(e) => setLotForm({ ...lotForm, quantity: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLotForm(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={saveLot}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!move} onOpenChange={(o) => !o && setMove(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("rg_move")} — <span className="font-mono">{move?.lot.lot}</span>
            </DialogTitle>
          </DialogHeader>
          {move && (
            <div className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="mv-kind">{t("rg_kind")}</Label>
                <Select
                  value={move.kind}
                  onValueChange={(v) => setMove({ ...move, kind: v as Movement["kind"] })}
                >
                  <SelectTrigger id="mv-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {KINDS.map((k) => (
                      <SelectItem key={k} value={k}>
                        {t(`rg_kind_${k}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="mv-qty">{t("rg_quantity")}</Label>
                <Input
                  id="mv-qty"
                  dir="ltr"
                  inputMode="decimal"
                  value={move.quantity}
                  onChange={(e) => setMove({ ...move, quantity: e.target.value })}
                />
                {move.kind === "adjust" && (
                  <p className="text-xs text-muted-foreground">{t("rg_adjust_hint")}</p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="mv-reason">{t("rg_reason")}</Label>
                <Input
                  id="mv-reason"
                  value={move.reason}
                  onChange={(e) => setMove({ ...move, reason: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMove(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={saveMove}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

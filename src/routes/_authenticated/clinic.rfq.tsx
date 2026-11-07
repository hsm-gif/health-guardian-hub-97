import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useServerFn } from "@tanstack/react-start";
import {
  createRFQ,
  listRFQs,
  getRFQ,
  inviteSuppliers,
  awardQuote,
  closeRFQ,
  listSuppliersForRFQ,
} from "@/lib/rfq.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Plus, Send, Trash2, Award, X, Copy } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { CURRENCY_OPTIONS, UNIT_DEFAULTS, useDistinctValues } from "@/hooks/use-distinct-values";
import { useI18n, errorText } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/clinic/rfq")({
  component: RFQPage,
});

type Clinic = { id: string; name: string };

function RFQPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const fnCreate = useServerFn(createRFQ);
  const fnList = useServerFn(listRFQs);
  const fnGet = useServerFn(getRFQ);
  const fnInvite = useServerFn(inviteSuppliers);
  const fnAward = useServerFn(awardQuote);
  const fnClose = useServerFn(closeRFQ);
  const fnSuppliers = useServerFn(listSuppliersForRFQ);

  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicId, setClinicId] = useState("");
  const [rfqs, setRfqs] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [openNew, setOpenNew] = useState(false);
  const [openDetail, setOpenDetail] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);

  const [form, setForm] = useState({
    title: "",
    deadline: "",
    currency: "DZD",
    notes: "",
    items: [{ name: "", sku: "", quantity: 1, unit: "unit", notes: "" }],
    supplier_ids: [] as string[],
  });

  const { data: unitOptions = [] } = useDistinctValues(
    "clinic_inventory",
    "unit",
    { column: "clinic_id", value: clinicId },
    UNIT_DEFAULTS,
  );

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
      const sup = await fnSuppliers();
      setSuppliers(sup);
    })();
  }, [user]);

  const reload = async () => {
    if (!clinicId) return;
    setRfqs(await fnList({ data: { clinic_id: clinicId } }));
  };
  useEffect(() => {
    reload();
  }, [clinicId]);

  const onSubmit = async () => {
    if (!clinicId || !form.title.trim()) return;
    try {
      await fnCreate({
        data: {
          clinic_id: clinicId,
          title: form.title,
          deadline: form.deadline || null,
          currency: form.currency,
          notes: form.notes || null,
          items: form.items
            .filter((i) => i.name.trim() && i.quantity > 0)
            .map((i) => ({
              ...i,
              sku: i.sku || null,
              notes: i.notes || null,
            })),
          supplier_ids: form.supplier_ids,
        },
      });
      toast.success(t("rfq_created"));
      setOpenNew(false);
      setForm({
        title: "",
        deadline: "",
        currency: "DZD",
        notes: "",
        items: [{ name: "", sku: "", quantity: 1, unit: "unit", notes: "" }],
        supplier_ids: [],
      });
      reload();
    } catch (e) {
      toast.error(errorText(e, t));
    }
  };

  const openRfq = async (id: string) => {
    setOpenDetail(id);
    setDetail(await fnGet({ data: { id } }));
  };

  return (
    <div className="container mx-auto p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("rfq_title")}</h1>
          <p className="text-muted-foreground text-sm">{t("rfq_subtitle")}</p>
        </div>
        <div className="flex gap-2">
          <Select value={clinicId} onValueChange={setClinicId}>
            <SelectTrigger aria-label={t("common_clinic")} className="w-[220px]">
              <SelectValue placeholder={t("common_clinic")} />
            </SelectTrigger>
            <SelectContent>
              {clinics.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Dialog open={openNew} onOpenChange={setOpenNew}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 me-1" /> {t("rfq_new")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{t("rfq_new_title")}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>{t("admin_help_title_field")}</Label>
                  <Input
                    aria-label={t("admin_help_title_field")}
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>{t("rfq_deadline")}</Label>
                    <Input
                      aria-label={t("rfq_deadline")}
                      type="datetime-local"
                      value={form.deadline}
                      onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>{t("currency")}</Label>
                    <SmartCombobox
                      value={form.currency}
                      onChange={(v) => setForm({ ...form, currency: v })}
                      options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                      allowFreeText={false}
                    />
                  </div>
                </div>
                <div>
                  <Label>{t("notes")}</Label>
                  <Textarea
                    aria-label={t("notes")}
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("rfq_items_requested")}</Label>
                  {form.items.map((it, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 mt-2">
                      <Input
                        aria-label={t("rfq_items_requested")}
                        className="col-span-4"
                        placeholder={t("common_name")}
                        value={it.name}
                        onChange={(e) => {
                          const v = [...form.items];
                          v[idx].name = e.target.value;
                          setForm({ ...form, items: v });
                        }}
                      />
                      <Input
                        className="col-span-2"
                        placeholder="SKU"
                        value={it.sku}
                        onChange={(e) => {
                          const v = [...form.items];
                          v[idx].sku = e.target.value;
                          setForm({ ...form, items: v });
                        }}
                      />
                      <Input
                        aria-label={t("rfq_qty")}
                        className="col-span-2"
                        type="number"
                        min={1}
                        value={it.quantity}
                        onChange={(e) => {
                          const v = [...form.items];
                          v[idx].quantity = Number(e.target.value);
                          setForm({ ...form, items: v });
                        }}
                      />
                      <div className="col-span-2">
                        <SmartCombobox
                          value={it.unit}
                          onChange={(v) => {
                            const arr = [...form.items];
                            arr[idx].unit = v;
                            setForm({ ...form, items: arr });
                          }}
                          options={unitOptions.map((u) => ({ value: u }))}
                          placeholder={t("rfq_unit")}
                          searchPlaceholder={t("rfq_unit_ellipsis")}
                          createLabel={t("common_add")}
                        />
                      </div>
                      <Button
                        className="col-span-2"
                        variant="ghost"
                        size="icon"
                        aria-label={t("a11y_remove")}
                        onClick={() => {
                          const v = form.items.filter((_, i) => i !== idx);
                          setForm({
                            ...form,
                            items: v.length
                              ? v
                              : [{ name: "", sku: "", quantity: 1, unit: "unit", notes: "" }],
                          });
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2"
                    onClick={() =>
                      setForm({
                        ...form,
                        items: [
                          ...form.items,
                          { name: "", sku: "", quantity: 1, unit: "unit", notes: "" },
                        ],
                      })
                    }
                  >
                    <Plus className="h-4 w-4 me-1" />
                    {t("common_add")}
                  </Button>
                </div>
                <div>
                  <Label>{t("rfq_invited_suppliers")}</Label>
                  <div className="max-h-40 overflow-y-auto border rounded-md p-2 space-y-1">
                    {suppliers.map((s) => (
                      <label key={s.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.supplier_ids.includes(s.id)}
                          onChange={(e) => {
                            setForm({
                              ...form,
                              supplier_ids: e.target.checked
                                ? [...form.supplier_ids, s.id]
                                : form.supplier_ids.filter((x) => x !== s.id),
                            });
                          }}
                        />
                        {s.name}{" "}
                        {s.email && <span className="text-muted-foreground">· {s.email}</span>}
                      </label>
                    ))}
                    {!suppliers.length && (
                      <p className="text-xs text-muted-foreground">{t("rfq_no_suppliers")}</p>
                    )}
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpenNew(false)}>
                  {t("cancel")}
                </Button>
                <Button onClick={onSubmit}>
                  <Send className="h-4 w-4 me-1" />{" "}
                  {form.supplier_ids.length ? t("rfq_create_send") : t("rfq_create")}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ui_number_short")}</TableHead>
                <TableHead>{t("admin_help_title_field")}</TableHead>
                <TableHead>{t("dash_status")}</TableHead>
                <TableHead>{t("rfq_deadline")}</TableHead>
                <TableHead>{t("rfq_quotes_received")}</TableHead>
                <TableHead></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rfqs.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-xs">{r.rfq_number}</TableCell>
                  <TableCell>{r.title}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        r.status === "awarded"
                          ? "default"
                          : r.status === "sent"
                            ? "secondary"
                            : "outline"
                      }
                    >
                      {statusLabel(t, r.status)}
                    </Badge>
                  </TableCell>
                  <TableCell>{r.deadline ? formatDateTime(r.deadline, lang) : "—"}</TableCell>
                  <TableCell>{r.rfq_quotes?.[0]?.count ?? 0}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="sm" onClick={() => openRfq(r.id)}>
                      {t("common_open")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {!rfqs.length && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground p-4">
                    {t("rfq_none")}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog
        open={!!openDetail}
        onOpenChange={(o) => {
          if (!o) {
            setOpenDetail(null);
            setDetail(null);
            reload();
          }
        }}
      >
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          {detail && (
            <RFQDetail
              data={detail}
              onAward={async (qid) => {
                await fnAward({ data: { rfq_id: detail.rfq.id, quote_id: qid } });
                toast.success(t("rfq_awarded_po"));
                setDetail(await fnGet({ data: { id: detail.rfq.id } }));
              }}
              onClose={async () => {
                await fnClose({ data: { id: detail.rfq.id, status: "closed" } });
                toast.success(t("rfq_closed"));
                setOpenDetail(null);
                reload();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RFQDetail({
  data,
  onAward,
  onClose,
}: {
  data: any;
  onAward: (id: string) => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const sortedQuotes = useMemo(
    () => [...data.quotes].sort((a: any, b: any) => Number(a.total) - Number(b.total)),
    [data.quotes],
  );
  const bestId = sortedQuotes[0]?.id;
  const copyLink = (token: string) => {
    navigator.clipboard.writeText(`${origin}/rfq/${token}`);
    toast.success(t("link_copied"));
  };
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {data.rfq.rfq_number} — {data.rfq.title}
        </DialogTitle>
      </DialogHeader>
      <div className="flex items-center gap-2">
        <Badge>{statusLabel(t, data.rfq.status)}</Badge>
        {data.rfq.deadline && (
          <span className="text-sm text-muted-foreground">
            {t("rfq_deadline_label")} {formatDateTime(data.rfq.deadline, lang)}
          </span>
        )}
        <div className="ms-auto">
          <Button variant="outline" size="sm" onClick={onClose}>
            <X className="h-4 w-4 me-1" />
            {t("rfq_close")}
          </Button>
        </div>
      </div>

      <div>
        <h3 className="font-semibold mb-2">{t("rfq_items")}</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("rfq_item")}</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead>{t("rfq_qty")}</TableHead>
              <TableHead>{t("rfq_unit")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.items.map((i: any) => (
              <TableRow key={i.id}>
                <TableCell>{i.name}</TableCell>
                <TableCell>{i.sku ?? "—"}</TableCell>
                <TableCell>{i.quantity}</TableCell>
                <TableCell>{i.unit}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div>
        <h3 className="font-semibold mb-2">{t("rfq_invited_suppliers")}</h3>
        <div className="space-y-1">
          {data.invitations.map((inv: any) => (
            <div key={inv.id} className="flex items-center gap-2 text-sm border rounded p-2">
              <span className="font-medium">{inv.suppliers?.name}</span>
              <Badge variant="outline">{statusLabel(t, inv.status)}</Badge>
              <Button
                size="sm"
                variant="ghost"
                className="ms-auto"
                onClick={() => copyLink(inv.access_token)}
              >
                <Copy className="h-3 w-3 me-1" />
                {t("rfq_copy_link")}
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="font-semibold mb-2">
          {t("rfq_quotes_received")} ({data.quotes.length})
        </h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("supplier")}</TableHead>
              <TableHead>{t("total")}</TableHead>
              <TableHead>{t("rfq_lead_time")}</TableHead>
              <TableHead>{t("rfq_validity")}</TableHead>
              <TableHead>{t("dash_status")}</TableHead>
              <TableHead></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedQuotes.map((q) => (
              <TableRow key={q.id} className={q.id === bestId ? "bg-primary/5" : ""}>
                <TableCell>
                  {q.suppliers?.name}{" "}
                  {q.id === bestId && <Badge className="ms-2">{t("rfq_best")}</Badge>}
                </TableCell>
                <TableCell className="font-mono">
                  {q.total} {q.currency}
                </TableCell>
                <TableCell>{q.delivery_days ?? "—"} j</TableCell>
                <TableCell>{q.valid_until ?? "—"}</TableCell>
                <TableCell>
                  <Badge variant={q.status === "awarded" ? "default" : "outline"}>
                    {statusLabel(t, q.status)}
                  </Badge>
                </TableCell>
                <TableCell>
                  {q.status === "submitted" && data.rfq.status !== "awarded" && (
                    <Button size="sm" onClick={() => onAward(q.id)}>
                      <Award className="h-4 w-4 me-1" />
                      {t("rfq_award")}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!data.quotes.length && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground p-4">
                  {t("rfq_no_quotes")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

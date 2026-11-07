import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FileText, Plus, Loader2, Download, CreditCard, Trash2, TestTube } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { PatientPicker } from "@/components/patients/PatientPicker";
import { useI18n, fmt } from "@/lib/i18n";
import { newInvoiceNumber, printInvoice, type InvoiceLine } from "@/lib/lab-pdf";
import { useMyLabLetterhead } from "@/hooks/use-letterhead";
import { formatDate } from "@/lib/format";
import { SampleInvoiceDialog } from "@/components/lab/SampleInvoiceDialog";

export const Route = createFileRoute("/_authenticated/lab/invoices")({
  component: LabInvoicesPage,
});

type BillingCode = {
  id: string;
  code: string;
  label_fr: string;
  unit_price: number;
  currency: string;
};
type Invoice = {
  id: string;
  invoice_number: string;
  patient_name: string;
  patient_phone: string | null;
  total: number;
  subtotal: number;
  tax: number;
  currency: string;
  status: string;
  created_at: string;
  sample_id: string | null;
  payer: string;
  coverage_percent: number;
  payer_amount: number;
  patient_amount: number | null;
};

function LabInvoicesPage() {
  const { lang, t } = useI18n();
  const { user } = useAuth();
  // Letterhead designed by the laboratory (/lab/documents), if any.
  const { data: labLetterhead } = useMyLabLetterhead();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [codes, setCodes] = useState<BillingCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [payOpen, setPayOpen] = useState<Invoice | null>(null);
  const [sampleOpen, setSampleOpen] = useState(false);

  const [form, setForm] = useState<{
    patient_name: string;
    patient_phone: string;
    items: InvoiceLine[];
  }>({ patient_name: "", patient_phone: "", items: [] });
  const [saving, setSaving] = useState(false);

  const [pay, setPay] = useState({ amount: "", method: "cash", reference: "" });

  const load = async () => {
    setLoading(true);
    const [{ data: inv }, { data: bc }] = await Promise.all([
      supabase.from("invoices").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("billing_codes").select("*").eq("active", true).order("code"),
    ]);
    setInvoices((inv ?? []) as Invoice[]);
    setCodes((bc ?? []) as BillingCode[]);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const addItem = (codeId: string) => {
    const c = codes.find((x) => x.id === codeId);
    if (!c) return;
    setForm({
      ...form,
      items: [
        ...form.items,
        {
          code: c.code,
          label: c.label_fr,
          quantity: 1,
          unit_price: Number(c.unit_price),
          line_total: Number(c.unit_price),
        },
      ],
    });
  };

  const updateQty = (i: number, qty: number) => {
    const items = [...form.items];
    items[i] = { ...items[i], quantity: qty, line_total: qty * items[i].unit_price };
    setForm({ ...form, items });
  };

  const removeItem = (i: number) => {
    setForm({ ...form, items: form.items.filter((_, idx) => idx !== i) });
  };

  const subtotal = form.items.reduce((s, it) => s + it.line_total, 0);

  const create = async () => {
    if (!form.patient_name.trim() || form.items.length === 0) {
      toast.error(t("lab_inv_required"));
      return;
    }
    setSaving(true);
    const invoice_number = newInvoiceNumber();
    const { data: inv, error } = await supabase
      .from("invoices")
      .insert({
        invoice_number,
        patient_name: form.patient_name.trim(),
        patient_phone: form.patient_phone || null,
        subtotal,
        tax: 0,
        total: subtotal,
        currency: "DZD",
        status: "pending",
        created_by: user?.id ?? null,
      })
      .select()
      .single();
    if (error || !inv) {
      toast.error(error?.message ?? t("error"));
      setSaving(false);
      return;
    }
    const { error: itemsErr } = await supabase.from("invoice_items").insert(
      form.items.map((it) => ({
        invoice_id: inv.id,
        code: it.code,
        label: it.label,
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: it.line_total,
      })),
    );
    setSaving(false);
    if (itemsErr) {
      toast.error(itemsErr.message);
      return;
    }
    toast.success(t("lab_inv_created"));
    setOpen(false);
    setForm({ patient_name: "", patient_phone: "", items: [] });
    load();
  };

  const downloadInvoice = async (inv: Invoice) => {
    const { data: items } = await supabase
      .from("invoice_items")
      .select("*")
      .eq("invoice_id", inv.id);
    await printInvoice(
      {
        invoice_number: inv.invoice_number,
        patient_name: inv.patient_name,
        patient_phone: inv.patient_phone,
        created_at: inv.created_at,
        items: (items ?? []) as InvoiceLine[],
        subtotal: Number(inv.subtotal),
        tax: Number(inv.tax),
        total: Number(inv.total),
        currency: inv.currency,
        status: inv.status,
        coverage:
          inv.payer !== "self"
            ? {
                payer: t(`inv_payer_${inv.payer}`),
                percent: Number(inv.coverage_percent),
                payer_amount: Number(inv.payer_amount),
                patient_amount: Number(inv.patient_amount ?? inv.total),
              }
            : null,
      },
      t,
      lang,
      labLetterhead,
    );
  };

  const recordPayment = async () => {
    if (!payOpen) return;
    const amount = Number(pay.amount);
    if (!amount || amount <= 0) {
      toast.error(t("lab_amount_invalid"));
      return;
    }
    const { error } = await supabase.from("payments").insert({
      invoice_id: payOpen.id,
      amount,
      method: pay.method,
      reference: pay.reference || null,
      currency: payOpen.currency,
      status: "completed",
      recorded_by: user?.id ?? null,
    });
    if (error) {
      toast.error(error.message);
      return;
    }
    // Paid once all payments (patient share and third-party payer) cover the total.
    const { data: paid } = await supabase
      .from("payments")
      .select("amount")
      .eq("invoice_id", payOpen.id)
      .eq("status", "completed");
    const sum = (paid ?? []).reduce((s, p) => s + Number(p.amount), 0);
    if (sum >= Number(payOpen.total) - 0.005) {
      await supabase.from("invoices").update({ status: "paid" }).eq("id", payOpen.id);
    }
    toast.success(t("lab_payment_saved"));
    setPayOpen(null);
    setPay({ amount: "", method: "cash", reference: "" });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <FileText className="h-6 w-6 text-primary" /> {t("lab_invoices")}
          </h1>
          <p className="text-sm text-muted-foreground">{t("lab_inv_title")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setSampleOpen(true)}>
            <TestTube className="h-4 w-4" /> {t("inv_from_sample")}
          </Button>
          <Button onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {t("new_invoice")}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {fmt(t("lab_inv_count"), { n: invoices.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-muted-foreground" />
          ) : invoices.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t("no_invoices")}</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("invoice_number")}</TableHead>
                  <TableHead>{t("patient_name")}</TableHead>
                  <TableHead>{t("total")}</TableHead>
                  <TableHead>{t("dash_status")}</TableHead>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead className="text-end">{t("common_actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoices.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-xs">{inv.invoice_number}</TableCell>
                    <TableCell>{inv.patient_name}</TableCell>
                    <TableCell>
                      {Number(inv.total).toFixed(2)} {inv.currency}
                      {inv.payer !== "self" && (
                        <div className="text-xs text-muted-foreground">
                          {t(`inv_payer_${inv.payer}`)} {Number(inv.coverage_percent)} % ·{" "}
                          {fmt(t("inv_patient_share"), {
                            amount: Number(inv.patient_amount ?? inv.total).toFixed(2),
                          })}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          inv.status === "paid"
                            ? "default"
                            : inv.status === "cancelled"
                              ? "destructive"
                              : "secondary"
                        }
                      >
                        {t(inv.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs">{formatDate(inv.created_at, lang)}</TableCell>
                    <TableCell className="space-x-1 text-end">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => downloadInvoice(inv)}
                        aria-label={t("download")}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                      {inv.status !== "paid" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t("common_payment")}
                          onClick={() => {
                            setPayOpen(inv);
                            setPay({
                              amount: String(
                                inv.payer !== "self"
                                  ? (inv.patient_amount ?? inv.total)
                                  : inv.total,
                              ),
                              method: "cash",
                              reference: "",
                            });
                          }}
                        >
                          <CreditCard className="h-4 w-4" />
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("new_invoice")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>{t("patient_name")}</Label>
                {user ? (
                  <PatientPicker
                    doctorId={user.id}
                    value={{ name: form.patient_name, phone: form.patient_phone }}
                    onChange={(v) =>
                      setForm({
                        ...form,
                        patient_name: v.name,
                        patient_phone: v.phone ?? form.patient_phone,
                      })
                    }
                  />
                ) : (
                  <Input
                    aria-label={t("patient_name")}
                    value={form.patient_name}
                    onChange={(e) => setForm({ ...form, patient_name: e.target.value })}
                  />
                )}
              </div>
              <div>
                <Label>{t("phone")}</Label>
                <Input
                  aria-label={t("phone")}
                  value={form.patient_phone}
                  onChange={(e) => setForm({ ...form, patient_phone: e.target.value })}
                />
              </div>
            </div>
            <div>
              <Label>{t("add_item")}</Label>
              <Select onValueChange={addItem}>
                <SelectTrigger aria-label={t("add_item")}>
                  <SelectValue placeholder={t("lab_choose_act")} />
                </SelectTrigger>
                <SelectContent>
                  {codes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {c.label_fr} ({Number(c.unit_price).toFixed(0)} {c.currency})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.items.length > 0 && (
              <div className="rounded border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("rs_code")}</TableHead>
                      <TableHead>{t("lab_designation")}</TableHead>
                      <TableHead>{t("rfq_qty")}</TableHead>
                      <TableHead>PU</TableHead>
                      <TableHead>{t("total")}</TableHead>
                      <TableHead></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {form.items.map((it, i) => (
                      <TableRow key={i}>
                        <TableCell className="font-mono text-xs">{it.code}</TableCell>
                        <TableCell className="text-xs">{it.label}</TableCell>
                        <TableCell>
                          <Input
                            aria-label={t("rfq_qty")}
                            type="number"
                            min={1}
                            value={it.quantity}
                            onChange={(e) => updateQty(i, Number(e.target.value) || 1)}
                            className="h-8 w-16"
                          />
                        </TableCell>
                        <TableCell>{it.unit_price.toFixed(2)}</TableCell>
                        <TableCell>{it.line_total.toFixed(2)}</TableCell>
                        <TableCell>
                          <Button
                            aria-label={t("delete")}
                            size="sm"
                            variant="ghost"
                            onClick={() => removeItem(i)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="border-t p-3 text-end font-semibold">
                  {t("total")} : {subtotal.toFixed(2)} DZD
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
            <Button onClick={create} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {sampleOpen && (
        <SampleInvoiceDialog
          onClose={() => setSampleOpen(false)}
          onCreated={() => {
            setSampleOpen(false);
            load();
          }}
        />
      )}

      <Dialog open={!!payOpen} onOpenChange={(o) => !o && setPayOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("record_payment")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>
                {t("amount")} ({payOpen?.currency})
              </Label>
              <Input
                aria-label={t("amount")}
                type="number"
                value={pay.amount}
                onChange={(e) => setPay({ ...pay, amount: e.target.value })}
              />
            </div>
            <div>
              <Label>{t("payment_method")}</Label>
              <Select value={pay.method} onValueChange={(v) => setPay({ ...pay, method: v })}>
                <SelectTrigger aria-label={t("payment_method")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t("cash")}</SelectItem>
                  <SelectItem value="card">{t("card")}</SelectItem>
                  <SelectItem value="bank_transfer">{t("bank_transfer")}</SelectItem>
                  <SelectItem value="cheque">{t("cheque")}</SelectItem>
                  <SelectItem value="third_party">{t("inv_third_party")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("common_reference")}</Label>
              <Input
                aria-label={t("common_reference")}
                value={pay.reference}
                onChange={(e) => setPay({ ...pay, reference: e.target.value })}
                placeholder={t("lab_payment_ref_placeholder")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setPayOpen(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={recordPayment}>{t("save")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { createStorefrontOrder } from "@/lib/storefronts.functions";
import { createPaymentIntent } from "@/lib/payments.functions";
import { useI18n, errorText } from "@/lib/i18n";

type Props = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  storefront: {
    id: string;
    kind: string;
    title: string;
    price_cents: number;
    currency: string;
    stock: number | null;
    payment_methods: string[];
    service_duration_minutes: number | null;
    service_location: string | null;
  };
  bankDetails?: { bank?: string; iban?: string; account_name?: string; notes?: string } | null;
};

export function OrderDialog({ open, onOpenChange, storefront, bankDetails }: Props) {
  const { t } = useI18n();
  const { user } = useAuth();
  const create = useServerFn(createStorefrontOrder);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    buyer_name: "",
    buyer_phone: "",
    buyer_email: "",
    delivery_address: "",
    quantity: 1,
    scheduled_at: "",
    service_location: "",
    notes: "",
    payment_method: (storefront.payment_methods[0] ?? "on_site") as
      "on_site" | "bank_transfer" | "stripe" | "chargily" | "satim_cib" | "edahabia",
    payment_proof_path: "",
  });
  const payIntent = useServerFn(createPaymentIntent);

  const upd = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const isService = storefront.kind === "service";

  const onProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!user || !e.target.files?.[0]) return;
    const f = e.target.files[0];
    const path = `${user.id}/${Date.now()}-${f.name}`;
    const { error } = await supabase.storage.from("storefront-proofs").upload(path, f);
    if (error) return toast.error(error.message);
    upd("payment_proof_path", path);
    toast.success(t("od_proof_uploaded"));
  };

  const submit = async () => {
    if (!user) return toast.error(t("od_login_first"));
    if (form.payment_method === "bank_transfer" && !form.payment_proof_path)
      return toast.error(t("od_add_proof"));
    setSubmitting(true);
    try {
      await create({
        data: {
          storefront_id: storefront.id,
          buyer_name: form.buyer_name,
          buyer_phone: form.buyer_phone,
          buyer_email: form.buyer_email || null,
          delivery_address: form.delivery_address || null,
          quantity: form.quantity,
          scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
          service_location: form.service_location || null,
          notes: form.notes || null,
          payment_method: form.payment_method,
          payment_proof_path: form.payment_proof_path || null,
        },
      });

      // Pour les paiements en ligne, on déclenche aussi un payment intent
      if (["stripe", "chargily", "satim_cib", "edahabia"].includes(form.payment_method)) {
        const intent = await payIntent({
          data: {
            provider_code: form.payment_method as "stripe" | "chargily" | "satim_cib" | "edahabia",
            amount_cents: storefront.price_cents * form.quantity,
            currency: storefront.currency,
            return_url: window.location.href.split("?")[0],
          },
        });
        if (intent.status === "ready" && intent.redirect_url) {
          window.location.href = intent.redirect_url;
          return;
        }
        toast.info(intent.message);
      } else {
        toast.success(isService ? t("od_booking_sent") : t("od_order_sent"));
      }
      onOpenChange(false);
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setSubmitting(false);
    }
  };

  const total = (storefront.price_cents * form.quantity) / 100;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {isService ? t("od_book_prefix") : t("od_order_prefix")}
            {storefront.title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>{t("full_name")}</Label>
              <Input
                aria-label={t("full_name")}
                value={form.buyer_name}
                onChange={(e) => upd("buyer_name", e.target.value)}
              />
            </div>
            <div>
              <Label>{t("phone")}</Label>
              <Input
                aria-label={t("phone")}
                value={form.buyer_phone}
                onChange={(e) => upd("buyer_phone", e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>{t("od_email_optional")}</Label>
            <Input
              aria-label={t("od_email_optional")}
              type="email"
              value={form.buyer_email}
              onChange={(e) => upd("buyer_email", e.target.value)}
            />
          </div>

          {!isService && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>{t("quantity")}</Label>
                  <Input
                    aria-label={t("quantity")}
                    type="number"
                    min={1}
                    max={storefront.stock ?? 50}
                    value={form.quantity}
                    onChange={(e) => upd("quantity", Math.max(1, Number(e.target.value) || 1))}
                  />
                </div>
                <div>
                  <Label>{t("total")}</Label>
                  <div className="rounded-md border bg-muted px-3 py-2 text-sm font-semibold">
                    {total.toLocaleString()} {storefront.currency}
                  </div>
                </div>
              </div>
              <div>
                <Label>{t("od_delivery_address")}</Label>
                <Textarea
                  aria-label={t("od_delivery_address")}
                  rows={2}
                  value={form.delivery_address}
                  onChange={(e) => upd("delivery_address", e.target.value)}
                />
              </div>
            </>
          )}

          {isService && (
            <>
              <div>
                <Label>{t("od_datetime")}</Label>
                <Input
                  aria-label={t("od_datetime")}
                  type="datetime-local"
                  value={form.scheduled_at}
                  onChange={(e) => upd("scheduled_at", e.target.value)}
                />
              </div>
              <div>
                <Label>{t("od_place")}</Label>
                <Input
                  aria-label={t("od_place")}
                  value={form.service_location}
                  onChange={(e) => upd("service_location", e.target.value)}
                  placeholder={storefront.service_location ?? ""}
                />
              </div>
            </>
          )}

          <div>
            <Label>{t("od_notes_optional")}</Label>
            <Textarea
              aria-label={t("od_notes_optional")}
              rows={2}
              value={form.notes}
              onChange={(e) => upd("notes", e.target.value)}
            />
          </div>

          <div>
            <Label>{t("payment_method")}</Label>
            <Select
              value={form.payment_method}
              onValueChange={(v) => upd("payment_method", v as typeof form.payment_method)}
            >
              <SelectTrigger aria-label={t("payment_method")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {storefront.payment_methods.includes("on_site") && (
                  <SelectItem value="on_site">{t("od_pay_on_site")}</SelectItem>
                )}
                {storefront.payment_methods.includes("bank_transfer") && (
                  <SelectItem value="bank_transfer">{t("od_pay_transfer")}</SelectItem>
                )}
                {storefront.payment_methods.includes("stripe") && (
                  <SelectItem value="stripe">{t("od_pay_stripe")}</SelectItem>
                )}
                {storefront.payment_methods.includes("chargily") && (
                  <SelectItem value="chargily">{t("od_pay_chargily")}</SelectItem>
                )}
                {storefront.payment_methods.includes("satim_cib") && (
                  <SelectItem value="satim_cib">{t("pm_satim_cib")}</SelectItem>
                )}
                {storefront.payment_methods.includes("edahabia") && (
                  <SelectItem value="edahabia">{t("od_pay_edahabia")}</SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          {form.payment_method === "bank_transfer" && (
            <div className="space-y-2 rounded border bg-muted/50 p-3 text-sm">
              <div className="font-medium">{t("od_bank_details")}</div>
              {bankDetails?.bank && (
                <div>
                  {t("sf_bank")} {bankDetails.bank}
                </div>
              )}
              {bankDetails?.account_name && (
                <div>
                  {t("sf_holder")} {bankDetails.account_name}
                </div>
              )}
              {bankDetails?.iban && <div className="font-mono">IBAN : {bankDetails.iban}</div>}
              {bankDetails?.notes && (
                <div className="text-muted-foreground">{bankDetails.notes}</div>
              )}
              <div>
                <Label className="text-xs">{t("od_transfer_proof")}</Label>
                <div className="flex items-center gap-2">
                  <Input type="file" accept="image/*,application/pdf" onChange={onProof} />
                  {form.payment_proof_path && <Upload className="h-4 w-4 text-success" />}
                </div>
              </div>
            </div>
          )}

          {form.payment_method === "stripe" && (
            <p className="rounded border bg-muted/50 p-3 text-xs text-muted-foreground">
              {t("od_stripe_pending")}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={submit} disabled={submitting || !form.buyer_name || !form.buyer_phone}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {isService ? t("od_confirm_booking") : t("od_confirm_order")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

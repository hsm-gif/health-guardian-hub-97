import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Loader2, Wallet, CheckCircle2 } from "lucide-react";
import { getTeleconsultationDetail } from "@/lib/teleconsultations.functions";
import {
  setTeleconsultationPrice,
  requestTeleconsultationPayment,
  markTeleconsultationPaid,
  listTeleconsultationPayments,
} from "@/lib/teleconsultation-payments.functions";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export function PaymentPanel({
  teleconsultationId,
  open,
  onOpenChange,
}: {
  teleconsultationId: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { lang, t } = useI18n();
  const detailFn = useServerFn(getTeleconsultationDetail);
  const setPriceFn = useServerFn(setTeleconsultationPrice);
  const requestPayFn = useServerFn(requestTeleconsultationPayment);
  const markPaidFn = useServerFn(markTeleconsultationPaid);
  const listPayFn = useServerFn(listTeleconsultationPayments);

  const { data: detail, refetch: refetchDetail } = useQuery({
    queryKey: ["tc-detail-pay", teleconsultationId],
    queryFn: () => detailFn({ data: { teleconsultationId } }),
    enabled: open,
  });
  const { data: txData, refetch: refetchTx } = useQuery({
    queryKey: ["tc-payments", teleconsultationId],
    queryFn: () => listPayFn({ data: { teleconsultationId } }),
    enabled: open,
  });

  const tc = detail?.teleconsultation as
    { price: number | null; currency: string | null; payment_status: string | null } | undefined;
  const transactions = (txData?.transactions ?? []) as Array<{
    id: string;
    provider_code: string;
    amount_cents: number;
    currency: string;
    status: string;
    created_at: string;
  }>;

  const [price, setPrice] = useState<string>("");
  const [currency, setCurrency] = useState<string>("DZD");
  const [provider, setProvider] = useState<"chargily" | "satim_cib" | "edahabia" | "stripe">(
    "chargily",
  );
  const [saving, setSaving] = useState(false);
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    if (tc) {
      setPrice(tc.price ? String(tc.price) : "");
      if (tc.currency) setCurrency(tc.currency);
    }
  }, [tc]);

  const saveSetPrice = async () => {
    const p = Number(price);
    if (!Number.isFinite(p) || p < 0) {
      toast.error(t("tc_fee_invalid"));
      return;
    }
    setSaving(true);
    try {
      await setPriceFn({
        data: { teleconsultationId, price: p, currency: currency.toUpperCase() },
      });
      toast.success(t("tc_fee_saved"));
      refetchDetail();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const requestPay = async () => {
    setRequesting(true);
    try {
      await requestPayFn({
        data: { teleconsultationId, providerCode: provider },
      });
      toast.success(t("tc_payment_requested"));
      refetchDetail();
      refetchTx();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setRequesting(false);
    }
  };

  const markPaid = async () => {
    try {
      await markPaidFn({ data: { teleconsultationId } });
      toast.success(t("tc_payment_confirmed"));
      refetchDetail();
      refetchTx();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const statusBadge = (s: string | null) => {
    if (s === "paid")
      return (
        <Badge className="bg-success text-success-foreground hover:bg-success">
          {t("tc_pay_paid")}
        </Badge>
      );
    if (s === "pending") return <Badge variant="secondary">{t("status_pending")}</Badge>;
    if (s === "failed") return <Badge variant="destructive">{t("tc_pay_failed")}</Badge>;
    return <Badge variant="outline">{t("tc_pay_undefined")}</Badge>;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="h-4 w-4" /> {t("tc_pay_title")}
          </DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">{t("common_status_label")}</span>
          {statusBadge(tc?.payment_status ?? null)}
          {tc?.price ? (
            <span className="ms-auto font-medium">
              {tc.price} {tc.currency ?? "DZD"}
            </span>
          ) : null}
        </div>

        <div className="space-y-3 border-y py-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label htmlFor="tc-price">{t("tc_fee")}</Label>
              <Input
                id="tc-price"
                type="number"
                min={0}
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tc-cur">{t("currency")}</Label>
              <Select value={currency} onValueChange={setCurrency}>
                <SelectTrigger id="tc-cur">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DZD">DZD</SelectItem>
                  <SelectItem value="EUR">EUR</SelectItem>
                  <SelectItem value="USD">USD</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <Button onClick={saveSetPrice} disabled={saving} variant="outline" className="w-full">
            {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t("tc_fee_save")}
          </Button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label>{t("tc_pay_method")}</Label>
              <Select value={provider} onValueChange={(v) => setProvider(v as typeof provider)}>
                <SelectTrigger aria-label={t("tc_pay_method")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="chargily">{t("tc_pay_chargily")}</SelectItem>
                  <SelectItem value="satim_cib">{t("tc_pay_satim")}</SelectItem>
                  <SelectItem value="edahabia">{t("tc_pay_edahabia")}</SelectItem>
                  <SelectItem value="stripe">{t("tc_pay_stripe")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button onClick={requestPay} disabled={requesting || !tc?.price} className="w-full">
                {requesting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                {t("tc_pay_request")}
              </Button>
            </div>
          </div>
          <Button
            onClick={markPaid}
            variant="outline"
            className="w-full"
            disabled={tc?.payment_status === "paid"}
          >
            <CheckCircle2 className="me-2 h-4 w-4" />
            {t("tc_pay_mark_paid")}
          </Button>
        </div>

        {transactions.length > 0 && (
          <div className="space-y-2 max-h-48 overflow-y-auto border-t pt-3">
            <p className="text-xs font-medium text-muted-foreground">{t("common_transactions")}</p>
            {transactions.map((tx) => (
              <div
                key={tx.id}
                className="flex items-center justify-between rounded-md border p-2 text-xs"
              >
                <div>
                  <div className="font-medium">
                    {(tx.amount_cents / 100).toFixed(2)} {tx.currency}
                  </div>
                  <div className="text-muted-foreground">
                    {tx.provider_code} · {formatDateTime(tx.created_at, lang)}
                  </div>
                </div>
                <Badge
                  variant={
                    tx.status === "succeeded"
                      ? "default"
                      : tx.status === "pending"
                        ? "secondary"
                        : "destructive"
                  }
                >
                  {tx.status === "succeeded"
                    ? t("tc_pay_paid")
                    : tx.status === "pending"
                      ? t("status_pending")
                      : t("tc_pay_failed")}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

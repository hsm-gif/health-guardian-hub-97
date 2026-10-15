import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CreditCard, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createPaymentIntent } from "@/lib/payments.functions";
import { useI18n } from "@/lib/i18n";

/**
 * Pay now through Chargily (Edahabia or CIB). Redirects to the gateway; the
 * webhook marks the transaction (and linked teleconsultation) as paid.
 */
export function PayOnlineButtons({
  amountCents,
  currency,
  teleconsultationId,
  orderId,
}: {
  amountCents: number;
  currency: string;
  teleconsultationId?: string;
  orderId?: string;
}) {
  const { t, lang } = useI18n();
  const pay = useServerFn(createPaymentIntent);
  const [busy, setBusy] = useState<"edahabia" | "cib" | null>(null);

  const start = async (method: "edahabia" | "cib") => {
    setBusy(method);
    try {
      const intent = await pay({
        data: {
          provider_code: "chargily",
          method,
          amount_cents: amountCents,
          currency,
          teleconsultation_id: teleconsultationId,
          order_id: orderId,
          return_url: window.location.href.split("?")[0],
          locale: lang === "ar" || lang === "en" ? lang : "fr",
        },
      });
      if (intent.redirect_url) {
        window.location.href = intent.redirect_url;
        return;
      }
      toast.info(intent.message_key ? t(intent.message_key) : intent.message);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      {(["edahabia", "cib"] as const).map((m) => (
        <Button key={m} onClick={() => start(m)} disabled={busy !== null}>
          {busy === m ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CreditCard className="h-4 w-4" />
          )}
          {t(m === "edahabia" ? "pay_edahabia" : "pay_cib")}
        </Button>
      ))}
    </div>
  );
}

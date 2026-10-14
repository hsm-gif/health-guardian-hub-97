import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/payments/stripe")({
  component: StripeConfig,
});

function StripeConfig() {
  const { t } = useI18n();
  return (
    <ProviderConfigForm
      code="stripe"
      title="Stripe (international)"
      description={t("pp_stripe_desc")}
      webhookPath="/api/public/payments/stripe/webhook"
      helpUrl="https://dashboard.stripe.com/apikeys"
      fields={[
        { key: "publishable_key", label: "Publishable key (pk_…)" },
        { key: "secret_key", label: "Secret key (sk_…)", secret: true },
        { key: "webhook_secret", label: "Webhook signing secret (whsec_…)", secret: true },
      ]}
    />
  );
}

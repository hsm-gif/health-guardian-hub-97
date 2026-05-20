import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";

export const Route = createFileRoute("/_authenticated/admin/payments/stripe")({
  component: () => (
    <ProviderConfigForm
      code="stripe"
      title="Stripe (international)"
      description="Cartes Visa/Mastercard internationales, Apple/Google Pay."
      webhookPath="/api/public/payments/stripe/webhook"
      helpUrl="https://dashboard.stripe.com/apikeys"
      fields={[
        { key: "publishable_key", label: "Publishable key (pk_…)" },
        { key: "secret_key", label: "Secret key (sk_…)", secret: true },
        { key: "webhook_secret", label: "Webhook signing secret (whsec_…)", secret: true },
      ]}
    />
  ),
});

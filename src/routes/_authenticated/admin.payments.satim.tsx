import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";

export const Route = createFileRoute("/_authenticated/admin/payments/satim")({
  component: () => (
    <ProviderConfigForm
      code="satim_cib"
      title="SATIM - Carte CIB"
      description="Passerelle interbancaire algérienne pour les paiements par carte CIB."
      webhookPath="/api/public/payments/satim/callback"
      helpUrl="https://www.satim.dz"
      fields={[
        { key: "merchant_id", label: "Merchant ID" },
        { key: "terminal_id", label: "Terminal ID" },
        { key: "secret_key", label: "Secret Key", secret: true },
        { key: "endpoint_url", label: "URL endpoint (test + prod)" },
        { key: "webhook_secret", label: "Webhook secret (HMAC)", secret: true },
      ]}
    />
  ),
});

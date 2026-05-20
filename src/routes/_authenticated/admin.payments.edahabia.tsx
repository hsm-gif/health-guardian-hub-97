import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";

export const Route = createFileRoute("/_authenticated/admin/payments/edahabia")({
  component: () => (
    <ProviderConfigForm
      code="edahabia"
      title="Algérie Poste - Edahabia"
      description="Passerelle Edahabia pour les cartes postales algériennes."
      webhookPath="/api/public/payments/edahabia/callback"
      helpUrl="https://www.poste.dz"
      fields={[
        { key: "merchant_id", label: "Identifiant marchand" },
        { key: "api_key", label: "Clé API", secret: true },
        { key: "endpoint_url", label: "URL endpoint" },
        { key: "webhook_secret", label: "Webhook secret", secret: true },
      ]}
    />
  ),
});

import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/payments/edahabia")({
  component: EdahabiaConfig,
});

function EdahabiaConfig() {
  const { t } = useI18n();
  return (
    <ProviderConfigForm
      code="edahabia"
      title="Algérie Poste - Edahabia"
      description={t("pp_edahabia_desc")}
      webhookPath="/api/public/payments/edahabia/callback"
      helpUrl="https://www.poste.dz"
      fields={[
        { key: "merchant_id", label: t("pp_merchant_id") },
        { key: "api_key", label: t("pp_api_key"), secret: true },
        { key: "endpoint_url", label: t("pp_endpoint") },
        { key: "webhook_secret", label: "Webhook secret", secret: true },
      ]}
    />
  );
}

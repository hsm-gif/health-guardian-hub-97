import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/payments/satim")({
  component: SatimConfig,
});

function SatimConfig() {
  const { t } = useI18n();
  return (
    <ProviderConfigForm
      code="satim_cib"
      title={t("pp_satim_title")}
      description={t("pp_satim_desc")}
      webhookPath="/api/public/payments/satim/callback"
      helpUrl="https://www.satim.dz"
      fields={[
        { key: "merchant_id", label: "Merchant ID" },
        { key: "terminal_id", label: "Terminal ID" },
        { key: "secret_key", label: "Secret Key", secret: true },
        { key: "endpoint_url", label: t("pp_endpoint_test_prod") },
        { key: "webhook_secret", label: "Webhook secret (HMAC)", secret: true },
      ]}
    />
  );
}

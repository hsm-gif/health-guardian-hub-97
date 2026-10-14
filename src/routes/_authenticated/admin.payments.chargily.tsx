import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/payments/chargily")({
  component: ChargilyConfig,
});

function ChargilyConfig() {
  const { t } = useI18n();
  return (
    <ProviderConfigForm
      code="chargily"
      title="Chargily Pay — Edahabia / CIB"
      description={t("pp_chargily_desc")}
      webhookPath="/api/public/payments/chargily/webhook"
      helpUrl="https://dev.chargily.com/pay-v2/introduction"
      fields={[
        { key: "secret_key", label: t("pp_chargily_secret"), secret: true },
        { key: "public_key", label: t("pp_chargily_public") },
      ]}
    />
  );
}

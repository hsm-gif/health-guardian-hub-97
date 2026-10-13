import { createFileRoute } from "@tanstack/react-router";
import { ProviderConfigForm } from "@/components/payments/ProviderConfigForm";

export const Route = createFileRoute("/_authenticated/admin/payments/chargily")({
  component: () => (
    <ProviderConfigForm
      code="chargily"
      title="Chargily Pay — Edahabia / CIB"
      description="Passerelle algérienne agréée pour les cartes Edahabia (Algérie Poste) et CIB. Le mode (test / production) détermine l'URL d'API utilisée ; saisir la clé secrète correspondante (test_sk_… ou live_sk_…). Les webhooks sont signés avec cette même clé."
      webhookPath="/api/public/payments/chargily/webhook"
      helpUrl="https://dev.chargily.com/pay-v2/introduction"
      fields={[
        { key: "secret_key", label: "Clé secrète API (test_sk_… / live_sk_…)", secret: true },
        { key: "public_key", label: "Clé publique (optionnelle)" },
      ]}
    />
  ),
});

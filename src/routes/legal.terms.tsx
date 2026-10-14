import { createFileRoute } from "@tanstack/react-router";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { fmt, useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
export const Route = createFileRoute("/legal/terms")({
  head: () => ({
    meta: [
      { title: "Conditions d'utilisation — MediLink" },
      {
        name: "description",
        content: "Conditions générales d'utilisation de la plateforme MediLink.",
      },
      { property: "og:title", content: "CGU — MediLink" },
      { property: "og:description", content: "Règles d'utilisation de MediLink." },
    ],
  }),
  component: withPublicLayout(TermsPage),
});

function TermsPage() {
  const { t, lang } = useI18n();
  return (
    <div className="bg-background">
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-4xl font-bold tracking-tight">{t("terms_title")}</h1>
        <p className="mt-3 text-muted-foreground">
          {fmt(t("legal_updated"), { date: formatDate("2026-05-14", lang) })}
        </p>

        <h2 className="mt-8 text-2xl font-semibold">{t("terms_s1_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("terms_s1")}</p>

        <h2 className="mt-8 text-2xl font-semibold">{t("terms_s2_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("terms_s2")}</p>

        <h2 className="mt-8 text-2xl font-semibold">{t("terms_s3_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("terms_s3")}</p>

        <h2 className="mt-8 text-2xl font-semibold">{t("terms_s4_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("terms_s4")}</p>
      </div>
    </div>
  );
}

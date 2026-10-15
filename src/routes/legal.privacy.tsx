import { createFileRoute } from "@tanstack/react-router";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { fmt, useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
export const Route = createFileRoute("/legal/privacy")({
  head: () => ({
    meta: [
      { title: "Confidentialité — MediLink" },
      {
        name: "description",
        content:
          "Politique de confidentialité de MediLink : comment nous protégeons vos données de santé.",
      },
      { property: "og:title", content: "Confidentialité — MediLink" },
      {
        property: "og:description",
        content: "Vos données médicales, protégées par conception.",
      },
    ],
  }),
  component: withPublicLayout(PrivacyPage),
});

function PrivacyPage() {
  const { t, lang } = useI18n();
  return (
    <div className="bg-background">
      <div className="container mx-auto max-w-3xl px-4 py-16 prose prose-slate dark:prose-invert">
        <h1 className="text-4xl font-bold tracking-tight">{t("privacy_title")}</h1>
        <p className="mt-3 text-muted-foreground">
          {fmt(t("legal_updated"), { date: formatDate("2026-05-14", lang) })}
        </p>

        <h2 className="mt-8 text-2xl font-semibold">{t("privacy_s1_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("privacy_s1")}</p>

        <h2 className="mt-8 text-2xl font-semibold">{t("privacy_s2_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("privacy_s2")}</p>

        <h2 className="mt-8 text-2xl font-semibold">{t("privacy_s3_title")}</h2>
        <p className="mt-2 text-muted-foreground">{t("privacy_s3")}</p>

        <h2 className="mt-8 text-2xl font-semibold">{t("privacy_s4_title")}</h2>
        <p className="mt-2 text-muted-foreground">
          {t("privacy_s4")}{" "}
          <a
            href="mailto:privacy@medilink.dz"
            className="text-primary underline underline-offset-2"
          >
            privacy@medilink.dz
          </a>
          .
        </p>
      </div>
    </div>
  );
}

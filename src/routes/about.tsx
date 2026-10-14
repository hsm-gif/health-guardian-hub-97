import { createFileRoute } from "@tanstack/react-router";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "À propos — MediLink" },
      {
        name: "description",
        content:
          "MediLink connecte patients, médecins et laboratoires en une seule plateforme sécurisée.",
      },
      { property: "og:title", content: "À propos — MediLink" },
      {
        property: "og:description",
        content: "Notre mission : simplifier la santé pour tous.",
      },
    ],
  }),
  component: withPublicLayout(AboutPage),
});

function AboutPage() {
  const { t } = useI18n();
  return (
    <div className="bg-background">
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-4xl font-bold tracking-tight">{t("about_title")}</h1>
        <p className="mt-4 text-lg text-muted-foreground">{t("about_intro")}</p>

        <h2 className="mt-10 text-2xl font-semibold">{t("about_mission_title")}</h2>
        <p className="mt-3 text-muted-foreground">{t("about_mission")}</p>

        <h2 className="mt-10 text-2xl font-semibold">{t("about_values_title")}</h2>
        <ul className="mt-3 list-disc space-y-2 ps-6 text-muted-foreground">
          <li>{t("about_value_privacy")}</li>
          <li>{t("about_value_ux")}</li>
          <li>{t("about_value_transparency")}</li>
          <li>{t("about_value_languages")}</li>
        </ul>
      </div>
    </div>
  );
}

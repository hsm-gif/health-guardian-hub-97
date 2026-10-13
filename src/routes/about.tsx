import { createFileRoute } from "@tanstack/react-router";

import { withPublicLayout } from "@/components/layout/PublicLayout";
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
  return (
    <div className="bg-background">

      <div className="container mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-4xl font-bold tracking-tight">À propos de MediLink</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          MediLink est une plateforme de santé connectée qui réunit patients,
          professionnels de santé et laboratoires d'analyses médicales sur un
          seul outil sécurisé, conçu pour l'Algérie et le monde arabe.
        </p>

        <h2 className="mt-10 text-2xl font-semibold">Notre mission</h2>
        <p className="mt-3 text-muted-foreground">
          Rendre la santé plus accessible, plus transparente et plus humaine
          grâce à des outils numériques modernes — sans jamais compromettre la
          confidentialité des données médicales.
        </p>

        <h2 className="mt-10 text-2xl font-semibold">Nos valeurs</h2>
        <ul className="mt-3 list-disc space-y-2 ps-6 text-muted-foreground">
          <li>Confidentialité des données patient — par conception.</li>
          <li>Ergonomie pour les professionnels en environnement clinique.</li>
          <li>Transparence des tarifs et des résultats.</li>
          <li>Multilinguisme natif (arabe, français).</li>
        </ul>
      </div>
    </div>
  );
}

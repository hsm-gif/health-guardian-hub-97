import { createFileRoute, Link } from "@tanstack/react-router";
import { Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  component: AboutPage,
});

function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto flex h-14 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <Stethoscope className="h-5 w-5 text-primary" />
            MediLink
          </Link>
          <Button asChild size="sm" variant="outline">
            <Link to="/">Accueil</Link>
          </Button>
        </div>
      </header>

      <main className="container mx-auto max-w-3xl px-4 py-16">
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
      </main>
    </div>
  );
}

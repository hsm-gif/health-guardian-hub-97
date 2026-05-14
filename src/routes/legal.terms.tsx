import { createFileRoute, Link } from "@tanstack/react-router";
import { Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  component: TermsPage,
});

function TermsPage() {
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
        <h1 className="text-4xl font-bold tracking-tight">
          Conditions générales d'utilisation
        </h1>
        <p className="mt-3 text-muted-foreground">
          Dernière mise à jour : 14 mai 2026
        </p>

        <h2 className="mt-8 text-2xl font-semibold">1. Objet</h2>
        <p className="mt-2 text-muted-foreground">
          Les présentes conditions encadrent l'utilisation de la plateforme
          MediLink par les patients, médecins, laboratoires et personnel
          administratif.
        </p>

        <h2 className="mt-8 text-2xl font-semibold">2. Compte utilisateur</h2>
        <p className="mt-2 text-muted-foreground">
          L'utilisateur est responsable de la confidentialité de ses
          identifiants. Tout accès non autorisé doit être signalé immédiatement.
        </p>

        <h2 className="mt-8 text-2xl font-semibold">3. Usage médical</h2>
        <p className="mt-2 text-muted-foreground">
          MediLink ne se substitue pas à une consultation médicale. En cas
          d'urgence, contactez le SAMU au 14.
        </p>

        <h2 className="mt-8 text-2xl font-semibold">4. Limitation de responsabilité</h2>
        <p className="mt-2 text-muted-foreground">
          MediLink met tout en œuvre pour la disponibilité du service mais ne
          peut garantir un fonctionnement sans interruption.
        </p>
      </main>
    </div>
  );
}

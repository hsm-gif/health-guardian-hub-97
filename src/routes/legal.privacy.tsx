import { createFileRoute } from "@tanstack/react-router";

import { withPublicLayout } from "@/components/layout/PublicLayout";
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
  return (
    <div className="bg-background">

      <div className="container mx-auto max-w-3xl px-4 py-16 prose prose-slate dark:prose-invert">
        <h1 className="text-4xl font-bold tracking-tight">
          Politique de confidentialité
        </h1>
        <p className="mt-3 text-muted-foreground">
          Dernière mise à jour : 14 mai 2026
        </p>

        <h2 className="mt-8 text-2xl font-semibold">1. Données collectées</h2>
        <p className="mt-2 text-muted-foreground">
          MediLink collecte uniquement les données nécessaires à la prestation
          des services médicaux : identité, coordonnées, historique médical,
          résultats d'analyses et informations de facturation.
        </p>

        <h2 className="mt-8 text-2xl font-semibold">2. Sécurité</h2>
        <p className="mt-2 text-muted-foreground">
          Toutes les données sont chiffrées en transit (TLS) et au repos.
          L'accès est strictement contrôlé par rôle (RBAC) et journalisé.
        </p>

        <h2 className="mt-8 text-2xl font-semibold">3. Partage</h2>
        <p className="mt-2 text-muted-foreground">
          Vos données médicales ne sont jamais vendues ni partagées avec des
          tiers à des fins commerciales. Elles ne sont accessibles qu'aux
          professionnels de santé que vous avez autorisés.
        </p>

        <h2 className="mt-8 text-2xl font-semibold">4. Vos droits</h2>
        <p className="mt-2 text-muted-foreground">
          Vous pouvez à tout moment consulter, exporter ou demander la
          suppression de vos données via votre profil ou par email à{" "}
          <a href="mailto:privacy@medilink.dz" className="text-primary">
            privacy@medilink.dz
          </a>
          .
        </p>
      </div>
    </div>
  );
}

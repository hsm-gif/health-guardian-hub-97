import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Tarifs — MediLink" },
      {
        name: "description",
        content:
          "Plans simples et transparents pour cabinets, laboratoires et patients sur la plateforme MediLink.",
      },
      { property: "og:title", content: "Tarifs — MediLink" },
      {
        property: "og:description",
        content: "Plans simples et transparents pour la santé connectée.",
      },
    ],
  }),
  component: PricingPage,
});

const PLANS = [
  {
    name: "Patient",
    price: "Gratuit",
    desc: "Pour les patients et leur famille",
    features: [
      "Réservation 24/7",
      "Accès aux résultats",
      "Téléchargement des factures",
      "Messagerie avec votre médecin",
    ],
    cta: { label: "Créer un compte", to: "/signup" },
  },
  {
    name: "Cabinet",
    price: "9 900 DZD",
    suffix: "/mois",
    desc: "Médecins indépendants et petits cabinets",
    features: [
      "Dossiers patients illimités",
      "Agenda + rappels",
      "Ordonnances et impression",
      "Facturation patient",
    ],
    cta: { label: "Demander une démo", to: "/contact" },
    highlight: true,
  },
  {
    name: "Laboratoire",
    price: "Sur devis",
    desc: "Laboratoires d'analyses médicales",
    features: [
      "Étiquettes 50×30 mm + QR",
      "Catalogue d'examens & tarifs",
      "Facturation automatisée",
      "Portail de résultats patient",
    ],
    cta: { label: "Nous contacter", to: "/contact" },
  },
];

function PricingPage() {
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

      <main className="container mx-auto px-4 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Tarifs
          </div>
          <h1 className="text-balance text-4xl font-bold tracking-tight">
            Des plans clairs pour chaque acteur de la santé
          </h1>
          <p className="mt-3 text-muted-foreground">
            Pas de frais cachés. Annulation à tout moment.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={`rounded-2xl border bg-card p-6 shadow-sm ${
                p.highlight ? "border-primary ring-2 ring-primary/20" : ""
              }`}
            >
              <div className="text-sm font-semibold text-primary">{p.name}</div>
              <div className="mt-3 flex items-baseline gap-1">
                <span className="text-3xl font-bold">{p.price}</span>
                {p.suffix && (
                  <span className="text-sm text-muted-foreground">
                    {p.suffix}
                  </span>
                )}
              </div>
              <p className="mt-2 text-sm text-muted-foreground">{p.desc}</p>
              <ul className="mt-5 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 text-success" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              <Button asChild className="mt-6 w-full">
                <Link to={p.cta.to}>{p.cta.label}</Link>
              </Button>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

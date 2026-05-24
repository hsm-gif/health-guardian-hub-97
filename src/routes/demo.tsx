import { createFileRoute, Link } from "@tanstack/react-router";
import { Copy, ArrowRight, Stethoscope, Building2, Users, FlaskConical, Truck, HeartPulse } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export const Route = createFileRoute("/demo")({
  component: DemoPage,
  head: () => ({
    meta: [
      { title: "Démo — Comptes d'essai MediLink" },
      {
        name: "description",
        content:
          "Testez la plateforme MediLink avec des comptes d'essai prêts à l'emploi : médecin, clinique, patient, laboratoire, fournisseur.",
      },
    ],
  }),
});

type Account = {
  role: string;
  email: string;
  password: string;
  icon: typeof Stethoscope;
  description: string;
  highlights: string[];
};

const ACCOUNTS: Account[] = [
  {
    role: "Médecin",
    email: "doctor.demo@medilink.test",
    password: "Demo2026!",
    icon: Stethoscope,
    description: "Vue praticien — consultation, ordonnances, dossiers patients.",
    highlights: ["Patients", "Visites & diagnostic", "Ordonnances", "Téléconsultation"],
  },
  {
    role: "Admin clinique",
    email: "clinic.demo@medilink.test",
    password: "Demo2026!",
    icon: Building2,
    description: "Gestion complète d'un cabinet ou polyclinique.",
    highlights: ["Équipe", "Stock & inventaire", "Comptabilité", "Analytics"],
  },
  {
    role: "Patient",
    email: "patient.demo@medilink.test",
    password: "Demo2026!",
    icon: HeartPulse,
    description: "Portail patient — RDV, ordonnances, téléconsultation.",
    highlights: ["Prise de RDV", "Mes ordonnances", "Mes résultats"],
  },
  {
    role: "Laboratoire",
    email: "lab.demo@medilink.test",
    password: "Demo2026!",
    icon: FlaskConical,
    description: "Vue technicien — échantillons, résultats, facturation.",
    highlights: ["Échantillons", "Résultats", "Factures labo"],
  },
  {
    role: "Fournisseur",
    email: "supplier.demo@medilink.test",
    password: "Demo2026!",
    icon: Truck,
    description: "Catalogue, commandes, boutique en ligne.",
    highlights: ["Produits", "Commandes", "Boutique"],
  },
];

function CredentialRow({ label, value }: { label: string; value: string }) {
  const copy = () => {
    navigator.clipboard.writeText(value);
    toast.success(`${label} copié`);
  };
  return (
    <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-mono truncate">{value}</p>
      </div>
      <Button size="icon" variant="ghost" onClick={copy} aria-label={`Copier ${label}`}>
        <Copy className="h-4 w-4" />
      </Button>
    </div>
  );
}

function DemoPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-12 px-4 max-w-5xl">
        <div className="text-center mb-10 space-y-3">
          <Badge variant="secondary" className="mb-2">
            <Users className="h-3 w-3" /> Accès libre
          </Badge>
          <h1 className="text-4xl font-bold">Testez MediLink en 1 clic</h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Comptes d'essai prêts à l'emploi pour explorer chaque rôle de la
            plateforme. Données fictives — aucun engagement.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {ACCOUNTS.map((acc) => {
            const Icon = acc.icon;
            return (
              <Card key={acc.email}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    {acc.role}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">{acc.description}</p>
                </CardHeader>
                <CardContent className="space-y-3">
                  <CredentialRow label="Email" value={acc.email} />
                  <CredentialRow label="Mot de passe" value={acc.password} />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {acc.highlights.map((h) => (
                      <Badge key={h} variant="outline" className="text-xs">
                        {h}
                      </Badge>
                    ))}
                  </div>
                  <Button asChild className="w-full" size="sm">
                    <Link to="/login">
                      Se connecter
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="mt-8 border-amber-500/30 bg-amber-500/5">
          <CardContent className="pt-6 text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">⚠️ Comptes partagés.</strong>{" "}
              Toutes les données saisies sur ces comptes sont visibles par les
              autres testeurs et peuvent être réinitialisées sans préavis.
              Pour évaluer la plateforme en conditions réelles,{" "}
              <Link to="/contact" className="text-primary underline">
                contactez-nous
              </Link>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

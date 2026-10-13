import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Check,
  Clock,
  Mail,
  ShieldCheck,
  Sparkles,
  Lock,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { withPublicLayout } from "@/components/layout/PublicLayout";
export const Route = createFileRoute("/demo")({
  component: withPublicLayout(DemoPage),
  head: () => ({
    meta: [
      { title: "Essai gratuit 7 jours — MediLink" },
      {
        name: "description",
        content:
          "Testez gratuitement MediLink pendant 7 jours. Toutes les fonctionnalités, sans engagement. Activation du compte après essai auprès du service commercial.",
      },
    ],
  }),
});

const STEPS = [
  {
    icon: Sparkles,
    title: "Créez votre compte",
    text: "Inscription en moins de 2 minutes — médecin, clinique, laboratoire ou fournisseur.",
  },
  {
    icon: Clock,
    title: "7 jours d'accès complet",
    text: "Toutes les fonctionnalités sont débloquées immédiatement. Pas de carte bancaire requise.",
  },
  {
    icon: Lock,
    title: "Gel automatique au 8ᵉ jour",
    text: "Vos données restent en sécurité. Le compte est mis en pause jusqu'à l'activation.",
  },
  {
    icon: Mail,
    title: "Activation commerciale",
    text: "Contactez notre équipe commerciale pour débloquer votre compte définitivement.",
  },
];

const INCLUDED = [
  "Dossiers patients & ordonnances illimités",
  "Rendez-vous, téléconsultation, rappels",
  "Facturation, comptabilité, stock",
  "Multi-utilisateurs avec rôles et permissions",
  "Multilingue (FR/EN/AR/ES) + mode sombre",
  "Sauvegarde et export complet en 1 clic",
];

function DemoPage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-16 px-4 max-w-4xl">
        <div className="text-center mb-12 space-y-4">
          <Badge variant="secondary" className="mb-2">
            <Sparkles className="h-3 w-3" /> Essai gratuit
          </Badge>
          <h1 className="text-4xl md:text-5xl font-bold">
            7 jours pour découvrir MediLink
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Toutes les fonctionnalités, sans carte bancaire, sans engagement.
            Au-delà des 7 jours, votre compte est mis en pause et activé
            par notre service commercial.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Button asChild size="lg">
              <Link to="/signup">
                Démarrer mon essai
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/contact">
                <Mail className="h-4 w-4" />
                Parler au service commercial
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 mb-10">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Card key={s.title}>
                <CardContent className="pt-6">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">
                        Étape {i + 1}
                      </p>
                      <h3 className="font-semibold mb-1">{s.title}</h3>
                      <p className="text-sm text-muted-foreground">{s.text}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="mb-10">
          <CardContent className="pt-6">
            <h2 className="font-semibold text-lg mb-4 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Ce qui est inclus pendant l'essai
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="pt-6 text-sm space-y-2">
            <p className="font-semibold flex items-center gap-2 text-foreground">
              <Clock className="h-4 w-4 text-warning-ink" />
              Que se passe-t-il après 7 jours&nbsp;?
            </p>
            <p className="text-muted-foreground">
              Votre compte est automatiquement <strong>gelé</strong> :
              connexion possible, mais accès en lecture seule jusqu'à
              activation. <strong>Vos données sont conservées</strong> en
              sécurité. Pour réactiver, il suffit de contacter notre service
              commercial — aucune donnée n'est perdue.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

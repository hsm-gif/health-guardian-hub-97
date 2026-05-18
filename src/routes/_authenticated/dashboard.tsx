import { createFileRoute, Link } from "@tanstack/react-router";
import { Building2, MessagesSquare, UserCircle2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: Dashboard,
});

function Dashboard() {
  const { t } = useI18n();
  const { user } = useAuth();

  const tiles = [
    {
      to: "/clinic/manage",
      label: t("my_clinic") || "Ma clinique",
      desc: "Gérer mon mini-site, équipe, RDV, stock, facturation, analyses…",
      icon: Building2,
      color: "from-primary/20 to-primary/5",
    },
    {
      to: "/social",
      label: t("social_feed") || "Réseaux sociaux",
      desc: "Publier, échanger avec la communauté médicale et patients.",
      icon: MessagesSquare,
      color: "from-accent/20 to-accent/5",
    },
    {
      to: "/profile",
      label: t("profile") || "Modifier mon profil",
      desc: "Mes informations, spécialités, langues, coordonnées.",
      icon: UserCircle2,
      color: "from-secondary/30 to-secondary/10",
    },
  ] as const;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {t("welcome")}, {user?.user_metadata?.full_name || user?.email}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Accès rapide à votre espace.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {tiles.map((tile) => (
          <Link key={tile.to} to={tile.to} className="group">
            <Card className="h-full transition-all hover:-translate-y-0.5 hover:shadow-lg">
              <CardContent
                className={`flex h-full flex-col gap-3 rounded-lg bg-gradient-to-br ${tile.color} p-6`}
              >
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-background/80 text-primary shadow-sm">
                  <tile.icon className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold">{tile.label}</h2>
                <p className="text-sm text-muted-foreground">{tile.desc}</p>
                <span className="mt-auto text-sm font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  Ouvrir →
                </span>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import {
  ShieldCheck,
  Pill,
  DollarSign,
  Code2,
  Tag,
  Truck,
  Megaphone,
  Building2,
  Users,
  Activity,
  Share2,
  IdCard,
  CreditCard,
  KeyRound,
  Webhook,
  Newspaper,
  BarChart3,
  Flag,
  Globe,
  Brain,
  Lock,
  MonitorDown,
  BookOpen,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

const TILES = [
  {
    to: "/admin/doctors",
    label: "Médecins",
    desc: "Comptes, rôles, validation",
    icon: ShieldCheck,
  },
  { to: "/admin/diseases", label: "Maladies", desc: "Catalogue des pathologies", icon: Pill },
  {
    to: "/admin/pricing",
    label: "Tarification services",
    desc: "Visites, ambulance, prélèvements…",
    icon: DollarSign,
  },
  {
    to: "/admin/billing-codes",
    label: "Codes d'actes",
    desc: "Nomenclature & prix unitaires",
    icon: Code2,
  },
  {
    to: "/admin/label-templates",
    label: "Étiquettes labo",
    desc: "Modèles d'impression",
    icon: Tag,
  },
  { to: "/admin/suppliers", label: "Fournisseurs", desc: "Comptes & catalogue", icon: Truck },
  {
    to: "/admin/ads",
    label: "Régie publicitaire",
    desc: "Pubs, sponsos, forfaits, playlists",
    icon: Megaphone,
  },
  {
    to: "/admin/plans",
    label: "Plans & abonnements",
    desc: "Tarifs, quotas IA, paiements",
    icon: DollarSign,
  },
  {
    to: "/admin/ai-settings",
    label: "Modèles IA",
    desc: "Modèles disponibles & coûts",
    icon: Activity,
  },
  {
    to: "/admin/fhir-partners",
    label: "FHIR / HL7",
    desc: "Partenaires interop & clés API",
    icon: Share2,
  },
  { to: "/admin/cps", label: "Cartes CPS", desc: "Vérification RPPS & cartes pros", icon: IdCard },
  {
    to: "/admin/payments",
    label: "Paiements",
    desc: "SATIM-CIB, Edahabia, Stripe & journal",
    icon: CreditCard,
  },
  {
    to: "/admin/api-keys",
    label: "Clés API",
    desc: "Tokens pour intégrations externes",
    icon: KeyRound,
  },
  {
    to: "/admin/webhooks",
    label: "Webhooks",
    desc: "Événements sortants & livraisons",
    icon: Webhook,
  },
  { to: "/admin/blog", label: "Blog", desc: "Articles SEO, FAQ & presse", icon: Newspaper },
  { to: "/admin/kpi", label: "KPI plateforme", desc: "MRR, ARR, DAU, churn", icon: BarChart3 },
  {
    to: "/admin/epidemiology",
    label: "Santé publique",
    desc: "Épidémiologie, alertes & rapports sanitaires",
    icon: BarChart3,
  },
  { to: "/admin/moderation", label: "Modération", desc: "Signalements & décisions IA", icon: Flag },
  { to: "/admin/sso", label: "SSO entreprise", desc: "SAML, domaines & provisioning", icon: Globe },
  { to: "/admin/rag", label: "RAG médical", desc: "Corpus, sources & requêtes", icon: Brain },
  {
    to: "/admin/permissions",
    label: "Matrice permissions",
    desc: "Cloisonnement RGPD par rôle",
    icon: Lock,
  },
  {
    to: "/admin/desktop-releases",
    label: "MediLink Desktop",
    desc: "Versions, bêta, déploiement progressif",
    icon: MonitorDown,
  },
  {
    to: "/admin/aide",
    label: "Centre d'aide",
    desc: "Guides, aide contextuelle, contenu traduit",
    icon: BookOpen,
  },
] as const;

function AdminOverview() {
  const { isPlatformAdmin, loading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !isPlatformAdmin) {
      navigate({ to: "/dashboard" });
    }
  }, [loading, isPlatformAdmin, navigate]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold">Administration plateforme</h1>
          <p className="text-sm text-muted-foreground">Configuration globale & supervision.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TILES.map((t) => (
          <Link key={t.to} to={t.to} className="group">
            <Card className="h-full transition hover:-translate-y-0.5 hover:shadow-md">
              <CardContent className="flex items-start gap-3 p-5">
                <div className="rounded-lg bg-primary-soft p-2 text-primary">
                  <t.icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-semibold">{t.label}</h2>
                  <p className="text-sm text-muted-foreground">{t.desc}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Building2 className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Vue mini-site</p>
              <p className="text-sm font-medium">Cliniques actives</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Users className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Comptes</p>
              <p className="text-sm font-medium">Médecins, patients, labo</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Activité</p>
              <p className="text-sm font-medium">Supervision globale</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

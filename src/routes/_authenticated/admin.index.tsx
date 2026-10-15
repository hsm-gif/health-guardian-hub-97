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
  Mail,
} from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminOverview,
});

const TILES = [
  {
    to: "/admin/doctors",
    label: "sp_doctors",
    desc: "adm_tile_doctors_desc",
    icon: ShieldCheck,
  },
  {
    to: "/admin/invitations",
    label: "adm_tile_invitations",
    desc: "adm_tile_invitations_desc",
    icon: Mail,
  },
  { to: "/admin/diseases", label: "admin_diseases", desc: "adm_tile_diseases_desc", icon: Pill },
  {
    to: "/admin/pricing",
    label: "adm_tile_pricing",
    desc: "adm_tile_pricing_desc",
    icon: DollarSign,
  },
  {
    to: "/admin/billing-codes",
    label: "billing_codes",
    desc: "adm_tile_billing_codes_desc",
    icon: Code2,
  },
  {
    to: "/admin/label-templates",
    label: "adm_tile_labels",
    desc: "adm_tile_labels_desc",
    icon: Tag,
  },
  { to: "/admin/suppliers", label: "suppliers", desc: "adm_tile_suppliers_desc", icon: Truck },
  {
    to: "/admin/ads",
    label: "adm_tile_ads",
    desc: "adm_tile_ads_desc",
    icon: Megaphone,
  },
  {
    to: "/admin/plans",
    label: "adm_tile_plans",
    desc: "adm_tile_plans_desc",
    icon: DollarSign,
  },
  {
    to: "/admin/ai-settings",
    label: "adm_tile_ai",
    desc: "adm_tile_ai_desc",
    icon: Activity,
  },
  {
    to: "/admin/fhir-partners",
    label: "adm_tile_fhir",
    desc: "adm_tile_fhir_desc",
    icon: Share2,
  },
  { to: "/admin/cps", label: "adm_tile_cps", desc: "adm_tile_cps_desc", icon: IdCard },
  {
    to: "/admin/payments",
    label: "nav_payments",
    desc: "adm_tile_payments_desc",
    icon: CreditCard,
  },
  {
    to: "/admin/api-keys",
    label: "adm_tile_api_keys",
    desc: "adm_tile_api_keys_desc",
    icon: KeyRound,
  },
  {
    to: "/admin/webhooks",
    label: "adm_tile_webhooks",
    desc: "adm_tile_webhooks_desc",
    icon: Webhook,
  },
  { to: "/admin/blog", label: "landing_nav_blog", desc: "adm_tile_blog_desc", icon: Newspaper },
  { to: "/admin/kpi", label: "adm_tile_kpi", desc: "adm_tile_kpi_desc", icon: BarChart3 },
  {
    to: "/admin/epidemiology",
    label: "adm_tile_epi",
    desc: "adm_tile_epi_desc",
    icon: BarChart3,
  },
  {
    to: "/admin/moderation",
    label: "nav_moderation",
    desc: "adm_tile_moderation_desc",
    icon: Flag,
  },
  { to: "/admin/sso", label: "adm_tile_sso", desc: "adm_tile_sso_desc", icon: Globe },
  { to: "/admin/rag", label: "adm_tile_rag", desc: "adm_tile_rag_desc", icon: Brain },
  {
    to: "/admin/permissions",
    label: "adm_tile_permissions",
    desc: "adm_tile_permissions_desc",
    icon: Lock,
  },
  {
    to: "/admin/privacy-register",
    label: "adm_tile_register",
    desc: "adm_tile_register_desc",
    icon: Lock,
  },
  {
    to: "/admin/desktop-releases",
    label: "help_category_desktop",
    desc: "adm_tile_desktop_desc",
    icon: MonitorDown,
  },
  {
    to: "/admin/aide",
    label: "landing_footer_link_help",
    desc: "adm_tile_help_desc",
    icon: BookOpen,
  },
] as const;

function AdminOverview() {
  const { t } = useI18n();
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
          <h1 className="text-2xl font-bold">{t("adm_title")}</h1>
          <p className="text-sm text-muted-foreground">{t("adm_subtitle")}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TILES.map((tile) => (
          <Link key={tile.to} to={tile.to} className="group">
            <Card className="h-full transition hover:-translate-y-0.5 hover:shadow-md">
              <CardContent className="flex items-start gap-3 p-5">
                <div className="rounded-lg bg-primary-soft p-2 text-primary">
                  <tile.icon className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-semibold">{t(tile.label)}</h2>
                  <p className="text-sm text-muted-foreground">{t(tile.desc)}</p>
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
              <p className="text-xs text-muted-foreground">{t("adm_mini_site")}</p>
              <p className="text-sm font-medium">{t("adm_active_clinics")}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Users className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">{t("adm_accounts")}</p>
              <p className="text-sm font-medium">{t("adm_accounts_desc")}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-5">
            <Activity className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">{t("adm_activity")}</p>
              <p className="text-sm font-medium">{t("adm_supervision")}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

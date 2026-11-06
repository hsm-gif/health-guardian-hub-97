import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useQuery } from "@tanstack/react-query";
import { ErrorState, LoadingState } from "@/components/common/PageStates";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

import { withPublicLayout } from "@/components/layout/PublicLayout";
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
  component: withPublicLayout(PricingPage),
});

type Plan = {
  code: string;
  name: string;
  name_ar: string | null;
  description: string | null;
  description_ar: string | null;
  price_cents: number;
  currency: string;
  text_tokens_monthly: number | null;
  image_count_monthly: number | null;
  video_seconds_monthly: number | null;
  max_storefronts: number | null;
  features: unknown;
};

const fmtNumber = (n: number, lang: string) =>
  new Intl.NumberFormat(lang === "ar" ? "ar-DZ" : "fr-DZ").format(n);

/** Feature bullets: `features.list` from the admin if present, else derived from quotas. */
function planFeatures(p: Plan, lang: string, t: (k: string) => string): string[] {
  const f = p.features as { list?: string[]; list_ar?: string[] } | null;
  const custom = lang === "ar" ? (f?.list_ar ?? f?.list) : f?.list;
  if (custom?.length) return custom;
  const out: string[] = [t("pricing_core")];
  out.push(
    p.text_tokens_monthly == null
      ? t("pricing_ai_unlimited")
      : `${t("pricing_ai_tokens")} : ${fmtNumber(p.text_tokens_monthly, lang)}`,
  );
  if (p.image_count_monthly == null || p.image_count_monthly > 0) {
    out.push(
      p.image_count_monthly == null
        ? t("pricing_images_unlimited")
        : `${t("pricing_images")} : ${fmtNumber(p.image_count_monthly, lang)}`,
    );
  }
  out.push(
    p.max_storefronts == null
      ? t("pricing_storefronts_unlimited")
      : `${t("pricing_storefronts")} : ${p.max_storefronts}`,
  );
  return out;
}

function PricingPage() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  // Active plans are publicly readable (RLS "plans_read_all"): no server key needed.
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["public-plans"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscription_plans")
        .select(
          "code, name, name_ar, description, description_ar, price_cents, currency, text_tokens_monthly, image_count_monthly, video_seconds_monthly, max_storefronts, features",
        )
        .eq("active", true)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
  const plans = (data ?? []) as Plan[];
  const ar = lang === "ar";
  const proCta = user
    ? { to: "/billing", label: t("pricing_choose") }
    : { to: "/demo", label: t("pricing_try") };

  return (
    <div className="bg-background">
      <div className="container mx-auto px-4 py-16">
        <div className="mx-auto max-w-2xl text-center">
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            {t("nav_pricing")}
          </div>
          <h1 className="text-balance text-4xl font-bold tracking-tight">{t("pricing_title")}</h1>
          <p className="mt-3 text-muted-foreground">{t("pricing_subtitle")}</p>
        </div>

        {isLoading ? (
          <LoadingState rows={3} className="mx-auto mt-12 max-w-3xl" />
        ) : isError ? (
          <ErrorState onRetry={() => refetch()} />
        ) : (
          <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <PlanCard
              name={t("pricing_patient")}
              price={t("pricing_free")}
              desc={t("pricing_patient_desc")}
              features={[t("pricing_patient_f1"), t("pricing_patient_f2"), t("pricing_patient_f3")]}
              cta={
                user
                  ? { to: "/patient", label: t("nav_my_space") }
                  : { to: "/signup", label: t("signup") }
              }
            />
            {plans.map((p, i) => (
              <PlanCard
                key={p.code}
                name={ar ? (p.name_ar ?? p.name) : p.name}
                price={
                  p.price_cents === 0
                    ? t("pricing_free")
                    : `${fmtNumber(p.price_cents / 100, lang)} ${p.currency === "DZD" ? t("pricing_currency") : p.currency}`
                }
                suffix={p.price_cents === 0 ? undefined : t("pricing_per_month")}
                desc={(ar ? p.description_ar : p.description) ?? ""}
                features={planFeatures(p, lang, t)}
                cta={proCta}
                highlight={i === 1}
              />
            ))}
          </div>
        )}

        <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted-foreground">
          {t("pricing_payment_note")}
        </p>
      </div>
    </div>
  );
}

function PlanCard({
  name,
  price,
  suffix,
  desc,
  features,
  cta,
  highlight = false,
}: {
  name: string;
  price: string;
  suffix?: string;
  desc: string;
  features: string[];
  cta: { to: string; label: string };
  highlight?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col rounded-2xl border bg-card p-6 shadow-sm",
        highlight && "border-primary ring-2 ring-primary/20",
      )}
    >
      <div className="text-sm font-semibold text-primary">{name}</div>
      <div className="mt-3 flex items-baseline gap-1">
        <span className="text-3xl font-bold">{price}</span>
        {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
      <ul className="mt-5 flex-1 space-y-2 text-sm">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2">
            <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <span>{f}</span>
          </li>
        ))}
      </ul>
      <Button asChild className="mt-6 w-full" variant={highlight ? "default" : "outline"}>
        <Link to={cta.to}>{cta.label}</Link>
      </Button>
    </div>
  );
}

import { createFileRoute, notFound } from "@tanstack/react-router";
import { isPathAvailable } from "@/modules/registry";
import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { getStorefrontBySlug } from "@/lib/storefronts.functions";
import { StorefrontView } from "@/components/storefronts/StorefrontView";
import { PixelLoader } from "@/components/storefronts/PixelLoader";
import { ConsentBanner } from "@/components/storefronts/ConsentBanner";
import { track, getSessionId } from "@/lib/storefront-tracker";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/p/$slug")({
  // Storefronts are an optional area (P6 / R1): no page when switched off.
  beforeLoad: ({ location }) => {
    if (!isPathAvailable(location.pathname)) throw notFound();
  },
  component: PublicStorefrontPage,
  head: ({ params }) => ({
    meta: [{ title: `Boutique — ${params.slug}` }, { name: "description", content: "MediLink" }],
  }),
});

type Data = Awaited<ReturnType<typeof getStorefrontBySlug>>;
type Variant = NonNullable<Data["experiment"]>["variants"][number];

const VAR_COOKIE = "sf_exp_";

function pickVariant(experimentId: string, variants: Variant[]): Variant | null {
  if (!variants.length) return null;
  if (typeof window === "undefined") return variants[0];
  const key = `${VAR_COOKIE}${experimentId}`;
  const stored = localStorage.getItem(key);
  const found = stored ? variants.find((v) => v.id === stored) : null;
  if (found) return found;
  const total = variants.reduce((s, v) => s + v.traffic_weight, 0) || 1;
  let roll = Math.random() * total;
  for (const v of variants) {
    roll -= v.traffic_weight;
    if (roll <= 0) {
      localStorage.setItem(key, v.id);
      return v;
    }
  }
  const fallback = variants[0];
  localStorage.setItem(key, fallback.id);
  return fallback;
}

function PublicStorefrontPage() {
  const { t } = useI18n();
  const { slug } = Route.useParams();
  const get = useServerFn(getStorefrontBySlug);

  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    get({ data: { slug } })
      .then(setData)
      .finally(() => setLoading(false));
  }, [slug, get]);

  const variant = useMemo(() => {
    if (!data?.experiment) return null;
    return pickVariant(data.experiment.id, data.experiment.variants);
  }, [data]);

  useEffect(() => {
    if (!data?.storefront) return;
    track(data.storefront.id, "view", { variantId: variant?.id ?? null });
    void getSessionId();
  }, [data, variant]);

  if (loading)
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );

  if (!data?.storefront) {
    return (
      <div className="container mx-auto py-20 text-center">
        <h1 className="text-2xl font-bold">{t("sp_not_found")}</h1>
        <p className="mt-2 text-muted-foreground">{t("sf_not_published")}</p>
      </div>
    );
  }

  const sf = data.storefront;
  const overrides = (variant?.overrides ?? {}) as Record<string, string | number | boolean | null>;

  // Apply simple overrides (title / subtitle / CTA)
  const merged = {
    ...sf,
    title: typeof overrides.title === "string" ? overrides.title : sf.title,
    subtitle: typeof overrides.subtitle === "string" ? overrides.subtitle : sf.subtitle,
  };

  return (
    <>
      <PixelLoader
        metaPixelId={sf.meta_pixel_id ?? null}
        googleAdsId={sf.google_ads_id ?? null}
        ga4MeasurementId={sf.ga4_measurement_id ?? null}
        consentMode={sf.tracking_consent_mode ?? "required"}
      />
      <StorefrontView
        storefront={merged}
        owner={data.owner}
        reviews={data.reviews}
        variantId={variant?.id ?? null}
      />
      <ConsentBanner mode={sf.tracking_consent_mode ?? "required"} />
    </>
  );
}

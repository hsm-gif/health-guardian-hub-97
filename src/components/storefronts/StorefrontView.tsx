import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Star, ShieldCheck, MapPin, Clock, ShoppingCart, Calendar } from "lucide-react";
import { OrderDialog } from "./OrderDialog";
import { track } from "@/lib/storefront-tracker";
import { trackPixelEvent } from "./PixelLoader";
import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

type Storefront = {
  id: string;
  owner_id: string;
  kind: string;
  title: string;
  subtitle: string | null;
  description_md: string | null;
  benefits: string[];
  faq: Array<{ q: string; a: string }>;
  hero_image_url: string | null;
  gallery: string[];
  template: string;
  price_cents: number;
  compare_at_cents: number | null;
  currency: string;
  stock: number | null;
  availability: string;
  service_duration_minutes: number | null;
  service_location: string | null;
  payment_methods: string[];
  slug: string;
};

type Owner = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  city: string | null;
  specialty: string | null;
  verified_badge: boolean | null;
} | null;

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

export function StorefrontView({
  storefront,
  owner,
  reviews,
  bankDetails,
  variantId,
}: {
  storefront: Storefront;
  owner: Owner;
  reviews: Review[];
  bankDetails?: { bank?: string; iban?: string; account_name?: string; notes?: string } | null;
  variantId?: string | null;
}) {
  const { lang, t } = useI18n();
  const [orderOpen, setOrderOpen] = useState(false);
  const isService = storefront.kind === "service";
  const price = (storefront.price_cents / 100).toLocaleString();
  const compare =
    storefront.compare_at_cents != null
      ? (storefront.compare_at_cents / 100).toLocaleString()
      : null;
  const avg =
    reviews.length > 0
      ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length
      : null;

  const template = storefront.template;
  const heroClass =
    template === "bold"
      ? "bg-gradient-to-br from-primary/20 via-background to-accent/10"
      : template === "clinical"
      ? "bg-info/10 "
      : template === "pharma"
      ? "bg-success/10 "
      : template === "minimal"
      ? "bg-background"
      : "bg-muted/30";

  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className={`border-b ${heroClass}`}>
        <div className="container mx-auto grid gap-8 px-4 py-10 md:grid-cols-2 md:py-16">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Badge variant="outline">{isService ? t("cm_service") : t("product")}</Badge>
              {storefront.availability === "in_stock" && !isService && (
                <Badge className="bg-success">{t("sv_in_stock")}</Badge>
              )}
              {avg && (
                <span className="flex items-center gap-1">
                  <Star className="h-3 w-3 fill-warning text-warning-ink" />
                  {avg.toFixed(1)} ({reviews.length})
                </span>
              )}
            </div>
            <h1 className="text-3xl font-bold md:text-5xl">{storefront.title}</h1>
            {storefront.subtitle && (
              <p className="text-lg text-muted-foreground">{storefront.subtitle}</p>
            )}

            <div className="flex items-end gap-3 pt-2">
              <div className="text-3xl font-bold">
                {price} {storefront.currency}
              </div>
              {compare && (
                <div className="text-lg text-muted-foreground line-through">
                  {compare}
                </div>
              )}
            </div>

            {isService && storefront.service_duration_minutes && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                {storefront.service_duration_minutes} min
                {storefront.service_location && (
                  <>
                    <span>·</span>
                    <MapPin className="h-4 w-4" />
                    {storefront.service_location}
                  </>
                )}
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button
                size="lg"
                onClick={() => {
                  track(storefront.id, "checkout_start", { variantId });
                  trackPixelEvent("InitiateCheckout", {
                    value: storefront.price_cents / 100,
                    currency: storefront.currency,
                  });
                  setOrderOpen(true);
                }}
              >
                {isService ? (
                  <>
                    <Calendar className="h-4 w-4" /> {t("rooms_book")}
                  </>
                ) : (
                  <>
                    <ShoppingCart className="h-4 w-4" /> {t("sv_order")}
                  </>
                )}
              </Button>
              {owner && (
                <Button variant="outline" size="lg" asChild>
                  <Link to="/u/$id" params={{ id: owner.id }}>
                    {t("sv_view_creator")}
                  </Link>
                </Button>
              )}
            </div>

            {owner && (
              <div className="flex items-center gap-3 pt-4 border-t">
                {owner.avatar_url && (
                  <img
                    src={owner.avatar_url}
                    alt=""
                    className="h-10 w-10 rounded-full object-cover"
                  />
                )}
                <div className="text-sm">
                  <div className="font-medium flex items-center gap-1">
                    {owner.full_name}
                    {owner.verified_badge && (
                      <ShieldCheck className="h-3 w-3 text-primary" />
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {owner.specialty} {owner.city && `· ${owner.city}`}
                  </div>
                </div>
              </div>
            )}
          </div>

          {storefront.hero_image_url && (
            <img
              src={storefront.hero_image_url}
              alt={storefront.title}
              className="aspect-square w-full rounded-2xl object-cover shadow-xl"
            />
          )}
        </div>
      </section>

      {/* Benefits */}
      {storefront.benefits.length > 0 && (
        <section className="container mx-auto px-4 py-10">
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {storefront.benefits.map((b, i) => (
              <Card key={i}>
                <CardContent className="flex gap-3 p-4">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                    {i + 1}
                  </div>
                  <div className="text-sm">{b}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Description */}
      {storefront.description_md && (
        <section className="container mx-auto max-w-3xl px-4 py-10">
          <div className="prose prose-sm max-w-none whitespace-pre-wrap dark:prose-invert">
            {storefront.description_md}
          </div>
        </section>
      )}

      {/* Gallery */}
      {storefront.gallery.length > 0 && (
        <section className="container mx-auto px-4 py-10">
          <h2 className="mb-4 text-2xl font-semibold">{t("tc_gallery")}</h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {storefront.gallery.map((g, i) => (
              <img key={i} src={g} alt="" className="aspect-square rounded-lg object-cover" />
            ))}
          </div>
        </section>
      )}

      {/* FAQ */}
      {storefront.faq.length > 0 && (
        <section className="container mx-auto max-w-3xl px-4 py-10">
          <h2 className="mb-4 text-2xl font-semibold">{t("help_faq")}</h2>
          <div className="space-y-3">
            {storefront.faq.map((f, i) => (
              <Card key={i}>
                <CardContent className="p-4">
                  <div className="font-medium">{f.q}</div>
                  <div className="mt-1 text-sm text-muted-foreground">{f.a}</div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Reviews */}
      {reviews.length > 0 && (
        <section className="container mx-auto max-w-3xl px-4 py-10">
          <h2 className="mb-4 text-2xl font-semibold">{t("sv_reviews")}</h2>
          <div className="space-y-3">
            {reviews.map((r) => (
              <Card key={r.id}>
                <CardContent className="space-y-1 p-4">
                  <div className="flex items-center gap-1 text-warning-ink">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Star key={i} className="h-3 w-3 fill-current" />
                    ))}
                  </div>
                  {r.comment && <div className="text-sm">{r.comment}</div>}
                  <div className="text-xs text-muted-foreground">
                    {formatDate(r.created_at, lang)}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Sticky CTA */}
      <div className="sticky bottom-0 border-t bg-background/95 backdrop-blur md:hidden">
        <div className="container mx-auto flex items-center justify-between px-4 py-3">
          <div className="font-bold">
            {price} {storefront.currency}
          </div>
          <Button
            onClick={() => {
              track(storefront.id, "checkout_start", { variantId });
              trackPixelEvent("InitiateCheckout", {
                value: storefront.price_cents / 100,
                currency: storefront.currency,
              });
              setOrderOpen(true);
            }}
          >
            {isService ? t("rooms_book") : t("sv_order")}
          </Button>
        </div>
      </div>

      <OrderDialog
        open={orderOpen}
        onOpenChange={setOrderOpen}
        storefront={storefront}
        bankDetails={bankDetails}
      />
    </div>
  );
}

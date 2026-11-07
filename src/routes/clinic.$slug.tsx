import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { ShareProfileButton } from "@/components/ShareProfileButton";
import { MessageUserButton } from "@/components/MessageUserButton";
import { ClinicAffiliatedDoctors } from "@/components/ClinicAffiliatedDoctors";
import { MapPin, Phone, Mail, Globe, Clock, Stethoscope, Calendar, Loader2 } from "lucide-react";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
export const Route = createFileRoute("/clinic/$slug")({
  component: withPublicLayout(ClinicPublicPage),
});

type Clinic = {
  id: string;
  slug: string;
  name: string;
  bio: string | null;
  specialties: string[];
  equipment: string[];
  images: string[];
  cover_image: string | null;
  logo_url: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  lat: number | null;
  lng: number | null;
  phone: string | null;
  phone_country_code: string | null;
  email: string | null;
  website: string | null;
  hours: Record<string, string>;
  owner_id: string;
};

type Service = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  duration_minutes: number | null;
};

const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const DAY_LABELS: Record<string, string> = {
  mon: "common_day_short_mon",
  tue: "common_day_short_tue",
  wed: "common_day_short_wed",
  thu: "common_day_short_thu",
  fri: "common_day_short_fri",
  sat: "common_day_short_sat",
  sun: "common_day_short_sun",
};

function ClinicPublicPage() {
  const { t } = useI18n();
  const { slug } = useParams({ from: "/clinic/$slug" });
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeImg, setActiveImg] = useState(0);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase.from("clinics").select("*").eq("slug", slug).maybeSingle();
      if (data) {
        setClinic(data as Clinic);
        const { data: svc } = await supabase
          .from("clinic_services")
          .select("*")
          .eq("clinic_id", data.id)
          .eq("active", true)
          .order("sort_order");
        setServices((svc as Service[]) ?? []);
      }
      setLoading(false);
    })();
  }, [slug]);

  useEffect(() => {
    if (clinic) {
      document.title = `${clinic.name} — MediLink`;
    }
  }, [clinic]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!clinic) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-semibold">{t("disp_not_found")}</h1>
        <Button asChild>
          <Link to="/">{t("back")}</Link>
        </Button>
      </div>
    );
  }

  const gallery = clinic.images?.length
    ? clinic.images
    : clinic.cover_image
      ? [clinic.cover_image]
      : [];
  const mapKey =
    import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY ??
    import.meta.env.VITE_LOVABLE_CONNECTOR_GOOGLE_MAPS_BROWSER_KEY;
  const hasCoords = clinic.lat != null && clinic.lng != null;
  const mapSrc =
    hasCoords && mapKey
      ? `https://www.google.com/maps/embed/v1/place?key=${mapKey}&q=${clinic.lat},${clinic.lng}&zoom=15`
      : null;

  return (
    <div className="min-h-screen bg-background">
      {/* Cover */}
      <div
        className="relative h-56 w-full bg-gradient-to-br from-primary/20 to-primary/5 md:h-72"
        style={
          clinic.cover_image
            ? {
                backgroundImage: `url(${clinic.cover_image})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }
            : undefined
        }
      >
        <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/30 to-transparent" />
      </div>

      <div className="container relative mx-auto -mt-20 px-4 pb-16">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex items-end gap-4">
            <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-background bg-card shadow-lg">
              {clinic.logo_url ? (
                <img
                  src={clinic.logo_url}
                  alt={clinic.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Stethoscope className="h-10 w-10 text-primary" />
              )}
            </div>
            <div className="pb-2">
              <h1 className="text-2xl font-bold md:text-3xl">{clinic.name}</h1>
              {(clinic.city || clinic.country) && (
                <p className="flex items-center gap-1 text-sm text-muted-foreground">
                  <MapPin className="h-3.5 w-3.5" />
                  {[clinic.city, clinic.country].filter(Boolean).join(", ")}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/u/$id" params={{ id: clinic.owner_id }}>
                <Calendar className="h-4 w-4" /> {t("book_appointment")}
              </Link>
            </Button>
            <MessageUserButton
              target="clinic"
              clinicId={clinic.id}
              label={t("cp_contact_clinic")}
              variant="outline"
            />
            <ShareProfileButton
              url={
                typeof window !== "undefined"
                  ? `${window.location.origin}/clinic/${clinic.slug}`
                  : ""
              }
              title={clinic.name}
              description={clinic.bio ?? `${clinic.name} — MediLink`}
            />
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-3">
          {/* Main */}
          <div className="space-y-6 lg:col-span-2">
            {/* Gallery */}
            {gallery.length > 0 && (
              <Card>
                <CardContent className="p-3">
                  <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
                    <img src={gallery[activeImg]} alt="" className="h-full w-full object-cover" />
                  </div>
                  {gallery.length > 1 && (
                    <div className="mt-2 flex gap-2 overflow-x-auto">
                      {gallery.map((src, i) => (
                        <button
                          key={i}
                          onClick={() => setActiveImg(i)}
                          className={`h-16 w-24 flex-shrink-0 overflow-hidden rounded-md border-2 transition ${
                            i === activeImg ? "border-primary" : "border-transparent opacity-70"
                          }`}
                        >
                          <img src={src} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Bio */}
            {clinic.bio && (
              <Card>
                <CardContent className="p-6">
                  <h2 className="mb-2 font-semibold">{t("landing_nav_about")}</h2>
                  <p className="whitespace-pre-wrap text-sm text-muted-foreground">{clinic.bio}</p>
                </CardContent>
              </Card>
            )}

            {/* Specialties */}
            {clinic.specialties?.length > 0 && (
              <Card>
                <CardContent className="p-6">
                  <h2 className="mb-3 font-semibold">{t("cm_tab_specialties")}</h2>
                  <div className="flex flex-wrap gap-2">
                    {clinic.specialties.map((s) => (
                      <Badge key={s} variant="secondary">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Equipment */}
            {clinic.equipment?.length > 0 && (
              <Card>
                <CardContent className="p-6">
                  <h2 className="mb-3 font-semibold">{t("cm_equipment")}</h2>
                  <div className="flex flex-wrap gap-2">
                    {clinic.equipment.map((e) => (
                      <Badge key={e} variant="outline">
                        {e}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Affiliated doctors */}
            <ClinicAffiliatedDoctors clinicId={clinic.id} />

            {/* Services */}
            {services.length > 0 && (
              <Card>
                <CardContent className="p-6">
                  <h2 className="mb-4 font-semibold">{t("cm_services_prices")}</h2>
                  <div className="space-y-3">
                    {services.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-start justify-between gap-4 border-b pb-3 last:border-0 last:pb-0"
                      >
                        <div className="min-w-0">
                          <p className="font-medium">{s.name}</p>
                          {s.description && (
                            <p className="text-xs text-muted-foreground">{s.description}</p>
                          )}
                          {s.duration_minutes && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              <Clock className="me-1 inline h-3 w-3" />
                              {s.duration_minutes} min
                            </p>
                          )}
                        </div>
                        <div className="flex-shrink-0 text-end">
                          <p className="font-semibold text-primary">
                            {s.price} <span className="text-xs">{s.currency}</span>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Map */}
            {mapSrc && (
              <Card>
                <CardContent className="p-3">
                  <iframe
                    title={t("ca_pm_card")}
                    src={mapSrc}
                    className="h-64 w-full rounded-lg border-0"
                    loading="lazy"
                  />
                </CardContent>
              </Card>
            )}
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            <Card>
              <CardContent className="space-y-3 p-6 text-sm">
                <h3 className="font-semibold">{t("contact")}</h3>
                {clinic.address && (
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" />
                    <span>{clinic.address}</span>
                  </div>
                )}
                {clinic.phone && (
                  <a
                    href={`tel:${clinic.phone_country_code ?? ""}${clinic.phone}`}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <span dir="ltr">
                      {clinic.phone_country_code} {clinic.phone}
                    </span>
                  </a>
                )}
                {clinic.email && (
                  <a
                    href={`mailto:${clinic.email}`}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <span>{clinic.email}</span>
                  </a>
                )}
                {clinic.website && (
                  <a
                    href={clinic.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    <span className="truncate">{clinic.website}</span>
                  </a>
                )}
              </CardContent>
            </Card>

            {clinic.hours && Object.keys(clinic.hours).length > 0 && (
              <Card>
                <CardContent className="p-6 text-sm">
                  <h3 className="mb-3 flex items-center gap-2 font-semibold">
                    <Clock className="h-4 w-4" /> {t("cm_tab_hours")}
                  </h3>
                  <div className="space-y-1.5">
                    {DAYS.map((d) => (
                      <div key={d} className="flex justify-between">
                        <span className="text-muted-foreground">{t(DAY_LABELS[d])}</span>
                        <span>{clinic.hours[d] || t("cp_closed")}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        <Separator className="my-8" />
        <p className="text-center text-xs text-muted-foreground">
          {t("clinic_powered_by")}{" "}
          <Link to="/" className="hover:underline">
            medilink
          </Link>
        </p>
      </div>
    </div>
  );
}

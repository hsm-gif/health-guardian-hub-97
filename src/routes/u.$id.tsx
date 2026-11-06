import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  MapPin,
  Stethoscope,
  Award,
  Wrench,
  Package,
  Languages,
  Globe,
  Phone,
  Building2,
  CalendarDays,
  Loader2,
  ArrowLeft,
  QrCode,
  UserPlus,
  Download,
  Copy,
} from "lucide-react";
import { ShareProfileButton } from "@/components/ShareProfileButton";
import { MessageUserButton } from "@/components/MessageUserButton";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { DoctorReviews } from "@/components/DoctorReviews";
import { UserPosts } from "@/components/social/UserPosts";

import { withPublicLayout } from "@/components/layout/PublicLayout";
export const Route = createFileRoute("/u/$id")({
  component: withPublicLayout(PublicProfilePage),
  head: ({ params }) => ({
    meta: [
      { title: "MediLink — Profile" },
      { name: "description", content: "Medical professional profile on MediLink" },
      { property: "og:title", content: "MediLink Profile" },
      { property: "og:description", content: "View this medical professional on MediLink" },
      { property: "og:type", content: "profile" },
      { property: "og:url", content: `/u/${params.id}` },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
});

type ProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  phone_country_code: string | null;
  specialty: string | null;
  country: string | null;
  city: string | null;
  region: string | null;
  clinic_name: string | null;
  clinic_address: string | null;
  website: string | null;
  years_experience: number | null;
  specialties: string[] | null;
  equipment: string[] | null;
  certifications: string[] | null;
  products: string[] | null;
  services: string[] | null;
  languages: string[] | null;
  verified_badge: boolean | null;
};

function PublicProfilePage() {
  const { id } = Route.useParams();
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const ar = lang === "ar";
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  const profileUrl =
    typeof window !== "undefined" ? `${window.location.origin}/u/${id}` : `/u/${id}`;

  const profileQuery = useQuery({
    queryKey: ["public_profile", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("public_profiles" as never)
        .select(
          "id, full_name, avatar_url, bio, specialty, country, city, region, clinic_name, clinic_address, website, years_experience, specialties, equipment, certifications, products, services, languages, verified_badge",
        )
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as ProfileRow | null;
    },
  });

  const rolesQuery = useQuery({
    queryKey: ["public_roles", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", id);
      if (error) throw error;
      return (data ?? []).map((r) => r.role as string);
    },
  });

  // Aggregate review stats for SEO + display
  const statsQuery = useQuery({
    queryKey: ["doctor_review_stats", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("doctor_review_stats" as never)
        .select("avg_rating, review_count")
        .eq("doctor_id", id)
        .maybeSingle();
      return (data ?? { avg_rating: 0, review_count: 0 }) as {
        avg_rating: number;
        review_count: number;
      };
    },
  });

  // Update <title>/og dynamically once data loaded + inject schema.org JSON-LD
  useEffect(() => {
    const p = profileQuery.data;
    if (!p) return;
    const name = p.full_name || t("cm_member");
    const sub = p.specialty || (p.specialties?.[0] ?? "");
    document.title = `${name}${sub ? " — " + sub : ""} | MediLink`;
    setMeta("description", p.bio ?? `${name} on MediLink`);
    setMeta("og:title", `${name}${sub ? " — " + sub : ""}`, true);
    setMeta("og:description", p.bio ?? `${name} on MediLink`, true);
    if (p.avatar_url) {
      setMeta("og:image", p.avatar_url, true);
      setMeta("twitter:image", p.avatar_url);
    }

    const roles = rolesQuery.data ?? [];
    const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");
    const isClinic = roles.includes("clinic_admin") || !!p.clinic_name;
    const stats = statsQuery.data;
    const ld: Record<string, unknown> = {
      "@context": "https://schema.org",
      "@type": isDoctor ? "Physician" : isClinic ? "MedicalOrganization" : "Person",
      name,
      url: profileUrl,
      ...(p.avatar_url ? { image: p.avatar_url } : {}),
      ...(p.bio ? { description: p.bio } : {}),
      ...(p.specialty ? { medicalSpecialty: p.specialty } : {}),
      ...(p.languages?.length ? { knowsLanguage: p.languages } : {}),
      ...(p.website ? { sameAs: [p.website] } : {}),
      ...(p.phone ? { telephone: [p.phone_country_code, p.phone].filter(Boolean).join(" ") } : {}),
      ...(p.clinic_name || p.city || p.country
        ? {
            address: {
              "@type": "PostalAddress",
              ...(p.clinic_address ? { streetAddress: p.clinic_address } : {}),
              ...(p.city ? { addressLocality: p.city } : {}),
              ...(p.region ? { addressRegion: p.region } : {}),
              ...(p.country ? { addressCountry: p.country } : {}),
            },
          }
        : {}),
      ...(p.clinic_name && isDoctor
        ? { worksFor: { "@type": "MedicalOrganization", name: p.clinic_name } }
        : {}),
      ...(stats && stats.review_count > 0
        ? {
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: Number(stats.avg_rating),
              reviewCount: stats.review_count,
              bestRating: 5,
              worstRating: 1,
            },
          }
        : {}),
    };
    setJsonLd("medilink-profile-ld", ld);
  }, [profileQuery.data, rolesQuery.data, statsQuery.data, ar, profileUrl]);

  const openQr = async () => {
    const url = await QRCode.toDataURL(profileUrl, { width: 512, margin: 2 });
    setQrDataUrl(url);
    setQrOpen(true);
  };

  const shareLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "MediLink", url: profileUrl });
        return;
      } catch {
        /* fallthrough */
      }
    }
    await navigator.clipboard.writeText(profileUrl);
    toast.success(t("link_copied"));
  };

  const downloadVCard = () => {
    const p = profileQuery.data;
    if (!p) return;
    const phone = [p.phone_country_code, p.phone].filter(Boolean).join(" ");
    const vcard = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `FN:${p.full_name ?? ""}`,
      p.specialty ? `TITLE:${p.specialty}` : "",
      p.clinic_name ? `ORG:${p.clinic_name}` : "",
      phone ? `TEL;TYPE=CELL:${phone}` : "",
      p.website ? `URL:${p.website}` : "",
      p.clinic_address || p.city || p.country
        ? `ADR;TYPE=WORK:;;${p.clinic_address ?? ""};${p.city ?? ""};;;${p.country ?? ""}`
        : "",
      p.bio ? `NOTE:${p.bio.replace(/\n/g, "\\n")}` : "",
      `URL;TYPE=MediLink:${profileUrl}`,
      "END:VCARD",
    ]
      .filter(Boolean)
      .join("\n");
    const blob = new Blob([vcard], { type: "text/vcard" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(p.full_name || "contact").replace(/\s+/g, "_")}.vcf`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (profileQuery.isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  const p = profileQuery.data;
  if (!p) {
    return <p className="py-12 text-center text-muted-foreground">{t("pub_not_found")}</p>;
  }

  const roles = rolesQuery.data ?? [];
  const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");
  const isLab = roles.includes("lab_technician");
  const isPatient = roles.includes("patient");
  const initials = (p.full_name || "U")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const locationLabel = [p.city, p.country].filter(Boolean).join(", ") || p.region || "";
  const phoneDisplay = [p.phone_country_code, p.phone].filter(Boolean).join(" ");

  const roleLabel = (r: string) => {
    if (ar) {
      return (
        (
          {
            doctor: "طبيب",
            clinic_admin: "مدير عيادة",
            patient: "مريض",
            lab_technician: "مخبر",
            admin: "مشرف",
            moderator: "مشرف محتوى",
            user: "عضو",
          } as Record<string, string>
        )[r] ?? r
      );
    }
    return r;
  };

  const isOwner = user?.id === id;

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-3 sm:p-6">
      {user ? (
        <Link
          to="/social"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          {t("back")}
        </Link>
      ) : (
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold">
          <span className="rounded-md bg-primary px-2 py-1 text-primary-foreground">MediLink</span>
        </Link>
      )}

      {/* Header card */}
      <Card className="overflow-hidden">
        <div className="h-28 bg-gradient-to-r from-primary/30 via-primary/10 to-transparent" />
        <CardContent className="-mt-12 space-y-3 p-4 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <Avatar className="h-24 w-24 border-4 border-background shadow">
              {p.avatar_url && <AvatarImage src={p.avatar_url} alt={p.full_name ?? ""} />}
              <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <h1 className="flex items-center gap-2 text-2xl font-bold">
                {p.full_name || t("cm_member")}
                <VerifiedBadge verified={p.verified_badge} size={20} />
              </h1>
              <div className="mt-1 flex flex-wrap gap-1">
                {roles.map((r) => (
                  <Badge key={r} variant="secondary" className="text-xs">
                    {roleLabel(r)}
                  </Badge>
                ))}
                {p.specialty && (
                  <Badge className="bg-primary/15 text-primary hover:bg-primary/20 text-xs">
                    <Stethoscope className="me-1 h-3 w-3" />
                    {p.specialty}
                  </Badge>
                )}
                {p.years_experience != null && (
                  <Badge variant="outline" className="text-xs">
                    <CalendarDays className="me-1 h-3 w-3" />
                    {p.years_experience} {t("pub_years_exp")}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {p.bio && <p className="whitespace-pre-wrap text-sm">{p.bio}</p>}

          <div className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {locationLabel && (
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4" /> {locationLabel}
              </span>
            )}
            {p.clinic_name && (
              <span className="flex items-center gap-2">
                <Building2 className="h-4 w-4" /> {p.clinic_name}
              </span>
            )}
            {phoneDisplay && user && (
              <span className="flex items-center gap-2">
                <Phone className="h-4 w-4" /> {phoneDisplay}
              </span>
            )}
            {p.website && (
              <a
                href={p.website}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 hover:text-foreground"
              >
                <Globe className="h-4 w-4" /> {p.website.replace(/^https?:\/\//, "")}
              </a>
            )}
          </div>

          {/* Action bar */}
          <div className="flex flex-wrap gap-2 pt-2">
            {isDoctor && user && (
              <Button asChild size="sm">
                <Link to="/book/$doctorId" params={{ doctorId: p.id }}>
                  {t("pub_book")}
                </Link>
              </Button>
            )}
            {user && !isOwner && (
              <Button size="sm" variant="outline" onClick={downloadVCard}>
                <UserPlus className="h-4 w-4" />
                {t("pub_save_contact")}
              </Button>
            )}
            {user && !isOwner && (
              <MessageUserButton
                target="user"
                userId={p.id}
                variant="outline"
                label={t("pub_message")}
              />
            )}
            <ShareProfileButton
              url={profileUrl}
              title={p.full_name || "MediLink"}
              description={p.bio ?? `${p.full_name ?? "Profil"} sur MediLink`}
              label={t("share_label")}
            />
            <Button size="sm" variant="outline" onClick={openQr}>
              <QrCode className="h-4 w-4" />
              {t("rx_qr_alt")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await navigator.clipboard.writeText(profileUrl);
                toast.success(t("link_copied"));
              }}
            >
              <Copy className="h-4 w-4" />
              {t("tc_copy_link")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Visitor CTA */}
      {!user && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm">
              <p className="font-semibold">{t("pub_signup_to_contact")}</p>
              <p className="text-muted-foreground">{t("pub_signup_desc")}</p>
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => navigate({ to: "/signup" })}>
                {t("sign_up")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => navigate({ to: "/login" })}>
                {t("sign_in")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Doctor sections */}
      {isDoctor && (
        <>
          <ListSection
            icon={Stethoscope}
            title={t("prof_specialties_treated")}
            items={p.specialties}
            emptyText={t("pub_not_specified")}
          />
          <ListSection
            icon={Wrench}
            title={t("prof_equipment")}
            items={p.equipment}
            emptyText={t("pub_not_specified")}
          />
          <ListSection
            icon={Award}
            title={t("prof_certifications_accreditations")}
            items={p.certifications}
            emptyText={t("pub_not_specified")}
          />
          <ListSection
            icon={Stethoscope}
            title={t("prof_services_offered")}
            items={p.services}
            emptyText="—"
          />
        </>
      )}
      {isPatient && !isDoctor && (
        <ListSection
          icon={Stethoscope}
          title={t("prof_conditions_monitored")}
          items={p.specialties}
          emptyText="—"
        />
      )}
      {(isLab || roles.includes("supplier")) && (
        <>
          <ListSection
            icon={Package}
            title={t("prof_products_supplies")}
            items={p.products}
            emptyText="—"
          />
          <ListSection
            icon={Stethoscope}
            title={t("prof_sales_specialties")}
            items={p.specialties}
            emptyText="—"
          />
          <ListSection
            icon={Award}
            title={t("prof_certifications_accreditations")}
            items={p.certifications}
            emptyText="—"
          />
        </>
      )}
      {(p.languages?.length ?? 0) > 0 && (
        <ListSection
          icon={Languages}
          title={t("prof_languages")}
          items={p.languages}
          emptyText="—"
        />
      )}

      <UserPosts userId={id} ar={ar} />

      <DoctorReviews doctorId={id} ar={ar} />

      <Dialog open={qrOpen} onOpenChange={setQrOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("prof_qr_title")}</DialogTitle>
          </DialogHeader>
          {qrDataUrl && (
            <div className="space-y-3">
              <img src={qrDataUrl} alt="QR" className="mx-auto h-64 w-64 rounded-lg border" />
              <p className="break-all text-center text-xs text-muted-foreground">{profileUrl}</p>
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = qrDataUrl;
                  a.download = "medilink-profile-qr.png";
                  a.click();
                }}
              >
                <Download className="h-4 w-4" />
                {t("prof_download_png")}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function setMeta(name: string, content: string, isProperty = false) {
  const attr = isProperty ? "property" : "name";
  let el = document.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setJsonLd(id: string, data: Record<string, unknown>) {
  let el = document.getElementById(id) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement("script");
    el.id = id;
    el.type = "application/ld+json";
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(data);
}

function ListSection({
  icon: Icon,
  title,
  items,
  emptyText,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  items: string[] | null | undefined;
  emptyText: string;
}) {
  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="h-4 w-4 text-primary" />
          {title}
        </div>
        {items && items.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {items.map((it) => (
              <Badge key={it} variant="outline" className="text-xs">
                {it}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{emptyText}</p>
        )}
      </CardContent>
    </Card>
  );
}

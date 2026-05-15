import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
} from "lucide-react";

export const Route = createFileRoute("/_authenticated/u/$id")({
  component: PublicProfilePage,
});

type ProfileRow = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  specialty: string | null;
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
};

function PublicProfilePage() {
  const { id } = Route.useParams();
  const { lang } = useI18n();
  const ar = lang === "ar";

  const profileQuery = useQuery({
    queryKey: ["public_profile", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select(
          "id, full_name, avatar_url, bio, phone, specialty, region, clinic_name, clinic_address, website, years_experience, specialties, equipment, certifications, products, services, languages",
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
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", id);
      if (error) throw error;
      return (data ?? []).map((r) => r.role as string);
    },
  });

  if (profileQuery.isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }
  const p = profileQuery.data;
  if (!p) {
    return (
      <p className="py-12 text-center text-muted-foreground">
        {ar ? "الملف غير موجود" : "Profile not found"}
      </p>
    );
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

  const roleLabel = (r: string) => {
    if (ar) {
      return (
        { doctor: "طبيب", clinic_admin: "مدير عيادة", patient: "مريض", lab_technician: "مخبر", admin: "مشرف", moderator: "مشرف محتوى", user: "عضو" }[r] ?? r
      );
    }
    return r;
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        to="/social"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {ar ? "رجوع" : "Back"}
      </Link>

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
              <h1 className="text-2xl font-bold">{p.full_name || (ar ? "عضو" : "Member")}</h1>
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
                {p.years_experience && (
                  <Badge variant="outline" className="text-xs">
                    <CalendarDays className="me-1 h-3 w-3" />
                    {p.years_experience} {ar ? "سنة خبرة" : "yrs exp."}
                  </Badge>
                )}
              </div>
            </div>
            {isDoctor && (
              <Button asChild size="sm">
                <Link
                  to="/book/$doctorId"
                  params={{ doctorId: p.id }}
                >
                  {ar ? "حجز موعد" : "Book"}
                </Link>
              </Button>
            )}
          </div>

          {p.bio && <p className="whitespace-pre-wrap text-sm">{p.bio}</p>}

          <div className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            {p.region && (
              <span className="flex items-center gap-2">
                <MapPin className="h-4 w-4" /> {p.region}
              </span>
            )}
            {p.clinic_name && (
              <span className="flex items-center gap-2">
                <Building2 className="h-4 w-4" /> {p.clinic_name}
              </span>
            )}
            {p.phone && (
              <span className="flex items-center gap-2">
                <Phone className="h-4 w-4" /> {p.phone}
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
        </CardContent>
      </Card>

      {/* Doctor sections */}
      {isDoctor && (
        <>
          <ListSection
            icon={Stethoscope}
            title={ar ? "التخصصات والأمراض المعالجة" : "Specialties & conditions treated"}
            items={p.specialties}
            emptyText={ar ? "لم تتم الإضافة بعد" : "Not specified"}
          />
          <ListSection
            icon={Wrench}
            title={ar ? "الأجهزة والمعدات" : "Equipment & devices"}
            items={p.equipment}
            emptyText={ar ? "لم تتم الإضافة بعد" : "Not specified"}
          />
          <ListSection
            icon={Award}
            title={ar ? "الشهادات والاعتمادات" : "Certifications"}
            items={p.certifications}
            emptyText={ar ? "لم تتم الإضافة بعد" : "Not specified"}
          />
          <ListSection
            icon={Stethoscope}
            title={ar ? "الخدمات المقدمة" : "Services offered"}
            items={p.services}
            emptyText={ar ? "—" : "—"}
          />
        </>
      )}

      {/* Patient sections */}
      {isPatient && !isDoctor && (
        <>
          <ListSection
            icon={Stethoscope}
            title={ar ? "الحالات الصحية المتابعة" : "Conditions monitored"}
            items={p.specialties}
            emptyText={ar ? "—" : "—"}
          />
        </>
      )}

      {/* Provider/Lab sections */}
      {(isLab || roles.includes("admin")) && (
        <>
          <ListSection
            icon={Package}
            title={ar ? "المنتجات والمواد" : "Products & supplies"}
            items={p.products}
            emptyText={ar ? "—" : "—"}
          />
          <ListSection
            icon={Stethoscope}
            title={ar ? "تخصصات البيع" : "Sales specialties"}
            items={p.specialties}
            emptyText={ar ? "—" : "—"}
          />
          <ListSection
            icon={Award}
            title={ar ? "الشهادات والاعتمادات" : "Certifications"}
            items={p.certifications}
            emptyText={ar ? "—" : "—"}
          />
        </>
      )}

      {/* Common: languages */}
      {(p.languages?.length ?? 0) > 0 && (
        <ListSection
          icon={Languages}
          title={ar ? "اللغات" : "Languages"}
          items={p.languages}
          emptyText="—"
        />
      )}
    </div>
  );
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

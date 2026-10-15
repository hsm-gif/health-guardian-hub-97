import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, CalendarClock, Loader2, MapPin, Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { WilayaSelect } from "@/components/common/WilayaSelect";
import { CommuneSelect } from "@/components/common/CommuneSelect";
import { useI18n } from "@/lib/i18n";
import { localeFor } from "@/lib/format";
import { WILAYAS } from "@/lib/wilayas";
import { SPOKEN_LANGUAGES, type SpokenLanguage } from "@/lib/directory";
import { searchDoctors } from "@/lib/slots.functions";

// Public doctor directory (É5 / 3.1): filters, next free slot, link to booking.
export const Route = createFileRoute("/medecins")({
  head: () => ({
    meta: [
      { title: "Trouver un médecin — MediLink" },
      {
        name: "description",
        content:
          "Annuaire des médecins en Algérie par wilaya, commune, spécialité et langue, avec la prochaine disponibilité.",
      },
    ],
  }),
  component: withPublicLayout(DirectoryPage),
});

function DirectoryPage() {
  const { t, lang } = useI18n();
  const ar = lang === "ar";
  const searchFn = useServerFn(searchDoctors);
  const [wilaya, setWilaya] = useState<string | null>(null);
  const [communeId, setCommuneId] = useState<number | null>(null);
  const [specialty, setSpecialty] = useState("");
  const [language, setLanguage] = useState<SpokenLanguage | "all">("all");
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState({});

  const { data, isFetching } = useQuery({
    queryKey: ["doctor-directory", filters],
    queryFn: () => searchFn({ data: filters }),
  });

  const apply = (e?: React.FormEvent) => {
    e?.preventDefault();
    setFilters({
      wilaya: wilaya ?? undefined,
      communeId: communeId ?? undefined,
      specialty: specialty.trim() || undefined,
      language: language === "all" ? undefined : language,
      q: q.trim() || undefined,
    });
  };

  const wilayaName = (code: string | null) => {
    const w = WILAYAS.find((x) => x.code === code);
    return w ? (ar ? w.nameAr : w.name) : null;
  };
  const slotLabel = (iso: string) =>
    new Date(iso).toLocaleString(localeFor(lang), {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Algiers",
    });

  return (
    <div className="container mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">{t("dir_title")}</h1>
        <p className="text-muted-foreground">{t("dir_subtitle")}</p>
      </div>

      <Card>
        <CardContent className="p-4">
          <form onSubmit={apply} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label htmlFor="dir-wilaya">{t("wilaya_label")}</Label>
              <WilayaSelect
                id="dir-wilaya"
                allowAll
                value={wilaya}
                onChange={(code) => {
                  setWilaya(code);
                  setCommuneId(null);
                }}
              />
            </div>
            <div>
              <Label htmlFor="dir-commune">{t("commune_label")}</Label>
              <CommuneSelect
                id="dir-commune"
                wilayaCode={wilaya}
                value={communeId}
                onChange={setCommuneId}
              />
            </div>
            <div>
              <Label htmlFor="dir-specialty">{t("specialty")}</Label>
              <Input
                id="dir-specialty"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder={t("dir_specialty_ph")}
              />
            </div>
            <div>
              <Label htmlFor="dir-language">{t("dir_language")}</Label>
              <Select
                value={language}
                onValueChange={(v) => setLanguage(v as SpokenLanguage | "all")}
              >
                <SelectTrigger id="dir-language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("dir_language_all")}</SelectItem>
                  {SPOKEN_LANGUAGES.map((l) => (
                    <SelectItem key={l} value={l}>
                      {t(`dir_lang_${l}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="dir-q">{t("dir_name")}</Label>
              <Input id="dir-q" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full">
                {isFetching ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                {t("dir_search")}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {!data ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : data.doctors.length === 0 ? (
        <p className="text-center text-muted-foreground">{t("dir_none")}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.doctors.map((d) => (
            <Card key={d.id}>
              <CardContent className="flex gap-4 p-4">
                <Avatar className="h-14 w-14">
                  <AvatarImage src={d.avatar_url ?? undefined} alt="" />
                  <AvatarFallback>{(d.full_name ?? "?").slice(0, 1)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex items-center gap-1 font-semibold">
                    {d.full_name}
                    {d.verified_badge && (
                      <BadgeCheck
                        className="h-4 w-4 text-primary"
                        aria-label={t("verified_identity")}
                      />
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">{d.specialty}</p>
                  {(d.clinic_name || d.wilaya_code || d.city) && (
                    <p className="flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">
                        {[d.clinic_name, d.city, wilayaName(d.wilaya_code)]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </p>
                  )}
                  {d.languages?.length > 0 && (
                    <p className="text-xs text-muted-foreground">{d.languages.join(", ")}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="flex items-center gap-1 text-sm">
                      <CalendarClock className="h-4 w-4 text-primary" />
                      {d.nextSlot ? slotLabel(d.nextSlot) : t("dir_no_slot")}
                    </span>
                    <Button asChild size="sm">
                      <Link to="/book/$doctorId" params={{ doctorId: d.id }}>
                        {t("request_appointment")}
                      </Link>
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

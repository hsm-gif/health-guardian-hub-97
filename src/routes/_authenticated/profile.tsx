import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import QRCode from "qrcode";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { COUNTRIES, CITIES } from "@/lib/locations";
import { WilayaSelect } from "@/components/common/WilayaSelect";
import { CommuneSelect } from "@/components/common/CommuneSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import {
  ImagePlus,
  X,
  ExternalLink,
  Loader2,
  Share2,
  QrCode,
  Copy,
  Download,
  MessageSquare,
  Megaphone,
} from "lucide-react";
import { DoctorClinicAffiliations } from "@/components/DoctorClinicAffiliations";
import { VerifiedBadge } from "@/components/VerifiedBadge";
import { useServerFn } from "@tanstack/react-start";
import { getAdPersonalization, setAdPersonalization, clearAdInterests } from "@/lib/ads.functions";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

type ProfileForm = {
  full_name: string;
  phone_country_code: string;
  phone: string;
  specialty: string;
  clinic_name: string;
  clinic_address: string;
  country: string;
  wilaya_code: string;
  commune_id: number | null;
  city: string;
  website: string;
  bio: string;
  years_experience: string;
  avatar_url: string;
  specialties: string[];
  equipment: string[];
  certifications: string[];
  products: string[];
  services: string[];
  languages: string[];
};

const empty: ProfileForm = {
  full_name: "",
  phone_country_code: "",
  phone: "",
  specialty: "",
  clinic_name: "",
  clinic_address: "",
  country: "",
  wilaya_code: "",
  commune_id: null,
  city: "",
  website: "",
  bio: "",
  years_experience: "",
  avatar_url: "",
  specialties: [],
  equipment: [],
  certifications: [],
  products: [],
  services: [],
  languages: [],
};

function ProfilePage() {
  const { user, roles } = useAuth();
  const { t, lang } = useI18n();
  const ar = lang === "ar";
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ProfileForm>(empty);
  const [acceptMessages, setAcceptMessages] = useState(true);
  const [savingMsg, setSavingMsg] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [verifiedBadge, setVerifiedBadge] = useState(false);
  const [adPerso, setAdPerso] = useState(true);
  const [adInterests, setAdInterestsList] = useState<string[]>([]);
  const [savingPerso, setSavingPerso] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const getPerso = useServerFn(getAdPersonalization);
  const setPerso = useServerFn(setAdPersonalization);
  const clearPerso = useServerFn(clearAdInterests);

  useEffect(() => {
    if (!user) return;
    getPerso({})
      .then((r) => {
        setAdPerso(r.enabled);
        setAdInterestsList(r.topInterests);
      })
      .catch(() => undefined);
  }, [user?.id]);

  const togglePerso = async (val: boolean) => {
    setSavingPerso(true);
    setAdPerso(val);
    try {
      await setPerso({ data: { enabled: val } });
      toast.success(val ? t("prof_perso_on") : t("prof_perso_off"));
    } catch {
      setAdPerso(!val);
      toast.error(t("error"));
    } finally {
      setSavingPerso(false);
    }
  };

  const resetInterests = async () => {
    setSavingPerso(true);
    try {
      await clearPerso({});
      setAdInterestsList([]);
      toast.success(t("prof_interests_reset"));
    } catch {
      toast.error(t("error"));
    } finally {
      setSavingPerso(false);
    }
  };

  const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");
  const isLab = roles.includes("lab_technician");
  const isPatient = roles.includes("patient") && !isDoctor && !isLab;

  const profileUrl =
    user && typeof window !== "undefined" ? `${window.location.origin}/u/${user.id}` : "";

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select(
          "full_name, phone, phone_country_code, specialty, clinic_name, clinic_address, country, wilaya_code, commune_id, city, region, website, bio, years_experience, avatar_url, specialties, equipment, certifications, products, services, languages, accept_messages, verified_badge",
        )
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setForm({
          full_name: data.full_name ?? "",
          phone_country_code: data.phone_country_code ?? "",
          phone: data.phone ?? "",
          specialty: data.specialty ?? "",
          clinic_name: data.clinic_name ?? "",
          clinic_address: data.clinic_address ?? "",
          country: data.country ?? "",
          wilaya_code: data.wilaya_code ?? "",
          commune_id: data.commune_id ?? null,
          // Backfill city from legacy region if city is empty
          city: data.city ?? data.region ?? "",
          website: data.website ?? "",
          bio: data.bio ?? "",
          years_experience: data.years_experience != null ? String(data.years_experience) : "",
          avatar_url: data.avatar_url ?? "",
          specialties: data.specialties ?? [],
          equipment: data.equipment ?? [],
          certifications: data.certifications ?? [],
          products: data.products ?? [],
          services: data.services ?? [],
          languages: data.languages ?? [],
        });
        setAcceptMessages(data.accept_messages !== false);
        setVerifiedBadge(!!data.verified_badge);
      }
      setLoading(false);
    })();
  }, [user]);

  const set = <K extends keyof ProfileForm>(k: K, v: ProfileForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const onAvatarPick = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast.error(t("prof_must_be_image"));
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error(t("prof_max_3mb"));
      return;
    }
    const ext = file.name.split(".").pop() || "jpg";
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("social-media")
      .upload(path, file, { cacheControl: "3600", upsert: false });
    if (error) {
      toast.error(error.message);
      return;
    }
    const { data } = supabase.storage.from("social-media").getPublicUrl(path);
    set("avatar_url", data.publicUrl);
    toast.success(t("prof_avatar_uploaded"));
  };

  const onSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: form.full_name.trim() || null,
        phone: form.phone.trim() || null,
        phone_country_code: form.phone_country_code || null,
        specialty: form.specialty.trim() || null,
        clinic_name: form.clinic_name.trim() || null,
        clinic_address: form.clinic_address.trim() || null,
        country: form.country || null,
        wilaya_code: form.country === "DZ" ? form.wilaya_code || null : null,
        commune_id: form.country === "DZ" ? form.commune_id : null,
        city: form.city.trim() || null,
        region: form.city.trim() || null, // keep legacy column in sync
        website: form.website.trim() || null,
        bio: form.bio.trim() || null,
        years_experience: form.years_experience ? Number(form.years_experience) : null,
        avatar_url: form.avatar_url || null,
        specialties: form.specialties,
        equipment: form.equipment,
        certifications: form.certifications,
        products: form.products,
        services: form.services,
        languages: form.languages,
      })
      .eq("id", user.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success(t("save"));
  };

  const copyLink = async () => {
    if (!profileUrl) return;
    await navigator.clipboard.writeText(profileUrl);
    toast.success(t("link_copied"));
  };

  const shareLink = async () => {
    if (!profileUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: "MediLink", url: profileUrl });
        return;
      } catch {
        /* */
      }
    }
    await copyLink();
  };

  const openQr = async () => {
    if (!profileUrl) return;
    const url = await QRCode.toDataURL(profileUrl, { width: 512, margin: 2 });
    setQrDataUrl(url);
    setQrOpen(true);
  };

  const toggleAcceptMessages = async (val: boolean) => {
    if (!user) return;
    setAcceptMessages(val);
    setSavingMsg(true);
    const { error } = await supabase
      .from("profiles")
      .update({ accept_messages: val })
      .eq("id", user.id);
    setSavingMsg(false);
    if (error) {
      toast.error(error.message);
      setAcceptMessages(!val);
    } else {
      toast.success(t("save"));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const initials = (form.full_name || user?.email || "U")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          {t("prof_title")}
          <VerifiedBadge verified={verifiedBadge} size={20} />
        </h1>
        {user && (
          <Button asChild variant="outline" size="sm">
            <Link to="/u/$id" params={{ id: user.id }} className="inline-flex items-center gap-1">
              {t("prof_view_public")}
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        )}
      </div>

      {/* Verification CTA */}
      {user && !verifiedBadge && (
        <Card className="border-info/30 bg-info/5">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="text-sm font-semibold">{t("prof_get_badge")}</div>
              <p className="text-xs text-muted-foreground">{t("prof_badge_desc")}</p>
            </div>
            <Button asChild size="sm">
              <Link to="/verification">{t("prof_start_verification")}</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Storefronts shortcuts */}
      {user && (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4">
            <div className="space-y-1">
              <div className="text-sm font-semibold">{t("prof_shops_products")}</div>
              <p className="text-xs text-muted-foreground">{t("prof_shops_desc")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link to="/storefronts">{t("nav_storefronts")}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/storefronts/orders">{t("nav_orders_received")}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/storefronts/my-orders">{t("prof_my_purchases")}</Link>
              </Button>
              <Button asChild size="sm" variant="secondary">
                <Link to="/billing">{t("prof_subscription")}</Link>
              </Button>
              <Button asChild size="sm" variant="secondary">
                <Link to="/security">{t("prof_security_mfa")}</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Share + QR */}
      {user && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="text-sm font-semibold">{t("prof_share_title")}</div>
            <div className="flex items-center gap-2">
              <Input
                aria-label={t("a11y_profile_link")}
                value={profileUrl}
                readOnly
                className="font-mono text-xs"
              />
              <Button size="sm" variant="outline" onClick={copyLink} aria-label={t("a11y_copy")}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={shareLink}>
                <Share2 className="h-4 w-4" />
                {t("share_label")}
              </Button>
              <Button size="sm" variant="outline" onClick={openQr}>
                <QrCode className="h-4 w-4" />
                {t("rx_qr_alt")}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{t("prof_share_desc")}</p>
          </CardContent>
        </Card>
      )}

      {/* Messaging preferences */}
      {user && (
        <Card>
          <CardContent className="flex items-start justify-between gap-4 p-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquare className="h-4 w-4 text-primary" />
                {t("prof_messages_in")}
              </div>
              <p className="text-xs text-muted-foreground">{t("prof_messages_desc")}</p>
            </div>
            <Switch
              aria-label={t("prof_messages_in")}
              checked={acceptMessages}
              disabled={savingMsg}
              onCheckedChange={toggleAcceptMessages}
            />
          </CardContent>
        </Card>
      )}

      {/* Ad personalization preferences */}
      {user && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Megaphone className="h-4 w-4 text-primary" />
                  {t("prof_ads_perso")}
                </div>
                <p className="text-xs text-muted-foreground">{t("prof_ads_perso_desc")}</p>
              </div>
              <Switch
                aria-label={t("prof_ads_perso")}
                checked={adPerso}
                disabled={savingPerso}
                onCheckedChange={togglePerso}
              />
            </div>
            {adPerso && adInterests.length > 0 && (
              <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                <div className="text-xs font-medium">{t("prof_interests")}</div>
                <div className="flex flex-wrap gap-1.5">
                  {adInterests.map((k) => (
                    <Badge key={k} variant="secondary" className="text-[10px]">
                      {k}
                    </Badge>
                  ))}
                </div>
                <Button size="sm" variant="ghost" disabled={savingPerso} onClick={resetInterests}>
                  {t("prof_reset")}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Avatar + bio */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex items-center gap-4">
            <Avatar className="h-20 w-20">
              {form.avatar_url && <AvatarImage src={form.avatar_url} alt={form.full_name} />}
              <AvatarFallback className="text-xl">{initials}</AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onAvatarPick(f);
                }}
              />
              <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="h-4 w-4" />
                {t("prof_change_avatar")}
              </Button>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
              <div className="flex flex-wrap gap-1">
                {roles.map((r) => (
                  <span
                    key={r}
                    className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div>
            <Label>{t("prof_short_bio")}</Label>
            <Textarea
              aria-label={t("prof_short_bio")}
              value={form.bio}
              onChange={(e) => set("bio", e.target.value)}
              rows={3}
              maxLength={400}
              placeholder={t("prof_bio_placeholder")}
            />
          </div>
        </CardContent>
      </Card>

      {/* Common identity */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          <Field
            label={t("full_name")}
            value={form.full_name}
            onChange={(v) => set("full_name", v)}
          />

          {/* Phone with int. dial code */}
          <div>
            <Label>{t("phone")}</Label>
            <div className="flex gap-2">
              <Select
                value={form.phone_country_code}
                onValueChange={(v) => set("phone_country_code", v)}
              >
                <SelectTrigger aria-label={t("phone")} className="w-[140px]">
                  <SelectValue placeholder={t("prof_dial_code")} />
                </SelectTrigger>
                <SelectContent>
                  {COUNTRIES.map((c) => (
                    <SelectItem key={`${c.code}-${c.dial}`} value={c.dial}>
                      {c.flag} {c.dial} {ar ? c.nameAr : c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={form.phone}
                onChange={(e) => set("phone", e.target.value.replace(/[^0-9\s-]/g, ""))}
                placeholder="555 123 456"
                maxLength={20}
                className="flex-1"
              />
            </div>
          </div>

          {/* Country */}
          <CountryField
            label={t("prof_country")}
            value={form.country}
            onChange={(v) => {
              set("country", v);
              // reset city if country changes and current city isn't in new list
              const list = CITIES[v] ?? [];
              if (form.city && !list.includes(form.city)) {
                // keep typed value but no-op
              }
            }}
            ar={ar}
          />

          {/* Wilaya (Algeria) */}
          {form.country === "DZ" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="wilaya">{t("wilaya_label")}</Label>
                <WilayaSelect
                  id="wilaya"
                  value={form.wilaya_code || null}
                  onChange={(code) =>
                    setForm((f) => ({ ...f, wilaya_code: code ?? "", commune_id: null }))
                  }
                />
              </div>
              <div>
                <Label htmlFor="commune">{t("commune_label")}</Label>
                <CommuneSelect
                  id="commune"
                  wilayaCode={form.wilaya_code || null}
                  value={form.commune_id}
                  onChange={(id) => set("commune_id", id)}
                />
              </div>
            </div>
          )}

          {/* City */}
          <CityField
            label={t("city")}
            country={form.country}
            value={form.city}
            onChange={(v) => set("city", v)}
            ar={ar}
          />

          <Field
            label={t("cm_website")}
            value={form.website}
            onChange={(v) => set("website", v)}
            placeholder="https://"
          />
          <TagsField
            label={t("prof_languages")}
            items={form.languages}
            onChange={(arr) => set("languages", arr)}
            placeholder={t("prof_add_language")}
          />
        </CardContent>
      </Card>

      {/* Doctor section */}
      {isDoctor && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="text-sm font-semibold text-primary">{t("prof_doctor_details")}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label={t("prof_primary_specialty")}
                value={form.specialty}
                onChange={(v) => set("specialty", v)}
              />
              <Field
                label={t("prof_years_experience")}
                value={form.years_experience}
                onChange={(v) => set("years_experience", v.replace(/[^0-9]/g, ""))}
              />
              <Field
                label={t("prof_clinic_name")}
                value={form.clinic_name}
                onChange={(v) => set("clinic_name", v)}
              />
              <Field
                label={t("prof_clinic_address")}
                value={form.clinic_address}
                onChange={(v) => set("clinic_address", v)}
              />
            </div>
            <TagsField
              label={t("prof_specialties_treated")}
              items={form.specialties}
              onChange={(arr) => set("specialties", arr)}
              placeholder={t("prof_eg_cardiology")}
            />
            <TagsField
              label={t("prof_equipment")}
              items={form.equipment}
              onChange={(arr) => set("equipment", arr)}
              placeholder={t("prof_eg_ecg")}
            />
            <TagsField
              label={t("prof_certifications")}
              items={form.certifications}
              onChange={(arr) => set("certifications", arr)}
              placeholder={t("prof_eg_acls")}
            />
            <TagsField
              label={t("prof_services_offered")}
              items={form.services}
              onChange={(arr) => set("services", arr)}
              placeholder={t("prof_eg_home_visit")}
            />
          </CardContent>
        </Card>
      )}

      {isDoctor && user && <DoctorClinicAffiliations doctorId={user.id} />}

      {isPatient && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="text-sm font-semibold text-primary">{t("prof_patient_details")}</h2>
            <TagsField
              label={t("prof_conditions_monitored")}
              items={form.specialties}
              onChange={(arr) => set("specialties", arr)}
              placeholder={t("prof_eg_diabetes")}
            />
          </CardContent>
        </Card>
      )}

      {(isLab || roles.includes("supplier")) && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="text-sm font-semibold text-primary">{t("prof_provider_details")}</h2>
            <TagsField
              label={t("prof_products_supplies")}
              items={form.products}
              onChange={(arr) => set("products", arr)}
              placeholder={t("prof_eg_syringes")}
            />
            <TagsField
              label={t("prof_sales_specialties")}
              items={form.specialties}
              onChange={(arr) => set("specialties", arr)}
              placeholder={t("prof_eg_lab_supplies")}
            />
            <TagsField
              label={t("prof_certifications_accreditations")}
              items={form.certifications}
              onChange={(arr) => set("certifications", arr)}
              placeholder={t("prof_eg_iso")}
            />
          </CardContent>
        </Card>
      )}

      <div className="sticky bottom-2 z-10 flex justify-end">
        <Button onClick={onSave} disabled={saving} size="lg">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("save")}
        </Button>
      </div>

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

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={200}
      />
    </div>
  );
}

function CountryField({
  label,
  value,
  onChange,
  ar,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  ar: boolean;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.nameAr.includes(query) ||
        c.code.toLowerCase().includes(q),
    );
  }, [query]);
  return (
    <div>
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}>
          <SelectValue placeholder={t("prof_select_country")} />
        </SelectTrigger>
        <SelectContent>
          <div className="p-2">
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("prof_search")}
              className="h-8"
            />
          </div>
          {list.map((c) => (
            <SelectItem key={c.code} value={c.code}>
              {c.flag} {ar ? c.nameAr : c.name}
            </SelectItem>
          ))}
          {list.length === 0 && (
            <p className="px-3 py-2 text-xs text-muted-foreground">{t("prof_no_results")}</p>
          )}
        </SelectContent>
      </Select>
    </div>
  );
}

function CityField({
  label,
  country,
  value,
  onChange,
  ar,
}: {
  label: string;
  country: string;
  value: string;
  onChange: (v: string) => void;
  ar: boolean;
}) {
  const { t } = useI18n();
  const listId = `cities-${country || "any"}`;
  const cities = CITIES[country] ?? [];
  return (
    <div>
      <Label>{label}</Label>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t("prof_start_typing")}
        list={listId}
        maxLength={120}
      />
      <datalist id={listId}>
        {cities.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </div>
  );
}

function TagsField({
  label,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (arr: string[]) => void;
  placeholder?: string;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (items.includes(v)) {
      setDraft("");
      return;
    }
    onChange([...items, v]);
    setDraft("");
  };
  const remove = (it: string) => onChange(items.filter((x) => x !== it));
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={placeholder}
          maxLength={80}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button type="button" variant="outline" onClick={add} aria-label={t("common_add")}>
          +
        </Button>
      </div>
      {items.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {items.map((it) => (
            <Badge key={it} variant="secondary" className="gap-1 text-xs">
              {it}
              <button
                onClick={() => remove(it)}
                className="rounded-full hover:bg-background/50"
                aria-label="remove"
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ImagePlus, X, ExternalLink, Loader2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

type ProfileForm = {
  full_name: string;
  phone: string;
  specialty: string;
  clinic_name: string;
  clinic_address: string;
  region: string;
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
  phone: "",
  specialty: "",
  clinic_name: "",
  clinic_address: "",
  region: "",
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
  const fileRef = useRef<HTMLInputElement>(null);

  const isDoctor = roles.includes("doctor") || roles.includes("clinic_admin");
  const isLab = roles.includes("lab_technician");
  const isPatient = roles.includes("patient") && !isDoctor && !isLab;

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select(
          "full_name, phone, specialty, clinic_name, clinic_address, region, website, bio, years_experience, avatar_url, specialties, equipment, certifications, products, services, languages",
        )
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setForm({
          full_name: data.full_name ?? "",
          phone: data.phone ?? "",
          specialty: data.specialty ?? "",
          clinic_name: data.clinic_name ?? "",
          clinic_address: data.clinic_address ?? "",
          region: data.region ?? "",
          website: data.website ?? "",
          bio: data.bio ?? "",
          years_experience:
            data.years_experience != null ? String(data.years_experience) : "",
          avatar_url: data.avatar_url ?? "",
          specialties: data.specialties ?? [],
          equipment: data.equipment ?? [],
          certifications: data.certifications ?? [],
          products: data.products ?? [],
          services: data.services ?? [],
          languages: data.languages ?? [],
        });
      }
      setLoading(false);
    })();
  }, [user]);

  const set = <K extends keyof ProfileForm>(k: K, v: ProfileForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const onAvatarPick = async (file: File) => {
    if (!user) return;
    if (!file.type.startsWith("image/")) {
      toast.error(ar ? "يجب أن تكون صورة" : "Must be an image");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error(ar ? "الحد الأقصى 3 ميجا" : "Max 3MB");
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
    toast.success(ar ? "تم رفع الصورة" : "Avatar uploaded");
  };

  const onSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: form.full_name.trim() || null,
        phone: form.phone.trim() || null,
        specialty: form.specialty.trim() || null,
        clinic_name: form.clinic_name.trim() || null,
        clinic_address: form.clinic_address.trim() || null,
        region: form.region.trim() || null,
        website: form.website.trim() || null,
        bio: form.bio.trim() || null,
        years_experience: form.years_experience
          ? Number(form.years_experience)
          : null,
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
        <h1 className="text-2xl font-bold">{ar ? "ملفي الشخصي" : "My profile"}</h1>
        {user && (
          <Button asChild variant="outline" size="sm">
            <Link
              to="/u/$id"
              params={{ id: user.id }}
              className="inline-flex items-center gap-1"
            >
              {ar ? "عرض عام" : "View public"}
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </Button>
        )}
      </div>

      {/* Avatar + bio */}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="flex items-center gap-4">
            <Avatar className="h-20 w-20">
              {form.avatar_url && (
                <AvatarImage src={form.avatar_url} alt={form.full_name} />
              )}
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
              <Button
                size="sm"
                variant="outline"
                onClick={() => fileRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                {ar ? "تغيير الصورة" : "Change avatar"}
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
            <Label>{ar ? "نبذة قصيرة" : "Short bio"}</Label>
            <Textarea
              value={form.bio}
              onChange={(e) => set("bio", e.target.value)}
              rows={3}
              maxLength={400}
              placeholder={
                ar
                  ? "عرّف بنفسك وخبرتك في سطر أو سطرين..."
                  : "Tell others about yourself in one or two lines..."
              }
            />
          </div>
        </CardContent>
      </Card>

      {/* Common identity */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
          <Field label={t("full_name")} value={form.full_name} onChange={(v) => set("full_name", v)} />
          <Field label={t("phone")} value={form.phone} onChange={(v) => set("phone", v)} />
          <Field
            label={ar ? "المنطقة / المدينة" : "Region / city"}
            value={form.region}
            onChange={(v) => set("region", v)}
          />
          <Field
            label={ar ? "الموقع الإلكتروني" : "Website"}
            value={form.website}
            onChange={(v) => set("website", v)}
            placeholder="https://"
          />
          <TagsField
            label={ar ? "اللغات" : "Languages"}
            items={form.languages}
            onChange={(arr) => set("languages", arr)}
            placeholder={ar ? "أضف لغة..." : "Add language..."}
          />
        </CardContent>
      </Card>

      {/* Doctor section */}
      {isDoctor && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="text-sm font-semibold text-primary">
              {ar ? "بيانات الطبيب" : "Doctor details"}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label={ar ? "التخصص الرئيسي" : "Primary specialty"}
                value={form.specialty}
                onChange={(v) => set("specialty", v)}
              />
              <Field
                label={ar ? "سنوات الخبرة" : "Years of experience"}
                value={form.years_experience}
                onChange={(v) => set("years_experience", v.replace(/[^0-9]/g, ""))}
              />
              <Field
                label={ar ? "اسم العيادة" : "Clinic name"}
                value={form.clinic_name}
                onChange={(v) => set("clinic_name", v)}
              />
              <Field
                label={ar ? "عنوان العيادة" : "Clinic address"}
                value={form.clinic_address}
                onChange={(v) => set("clinic_address", v)}
              />
            </div>
            <TagsField
              label={ar ? "التخصصات / الأمراض المعالجة" : "Specialties / conditions treated"}
              items={form.specialties}
              onChange={(arr) => set("specialties", arr)}
              placeholder={ar ? "مثال: أمراض القلب" : "e.g. Cardiology"}
            />
            <TagsField
              label={ar ? "الأجهزة والمعدات" : "Equipment & devices"}
              items={form.equipment}
              onChange={(arr) => set("equipment", arr)}
              placeholder={ar ? "مثال: جهاز ECG" : "e.g. Portable ECG"}
            />
            <TagsField
              label={ar ? "الشهادات" : "Certifications"}
              items={form.certifications}
              onChange={(arr) => set("certifications", arr)}
              placeholder={ar ? "مثال: ACLS" : "e.g. ACLS"}
            />
            <TagsField
              label={ar ? "الخدمات المقدمة" : "Services offered"}
              items={form.services}
              onChange={(arr) => set("services", arr)}
              placeholder={ar ? "مثال: زيارة منزلية" : "e.g. Home visit"}
            />
          </CardContent>
        </Card>
      )}

      {/* Patient section */}
      {isPatient && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="text-sm font-semibold text-primary">
              {ar ? "بيانات المريض" : "Patient details"}
            </h2>
            <TagsField
              label={ar ? "الحالات الصحية المتابعة" : "Conditions monitored"}
              items={form.specialties}
              onChange={(arr) => set("specialties", arr)}
              placeholder={ar ? "مثال: السكري" : "e.g. Diabetes"}
            />
          </CardContent>
        </Card>
      )}

      {/* Provider/Lab section */}
      {(isLab || roles.includes("admin")) && (
        <Card>
          <CardContent className="space-y-3 p-4">
            <h2 className="text-sm font-semibold text-primary">
              {ar ? "بيانات المورد / المخبر" : "Provider / lab details"}
            </h2>
            <TagsField
              label={ar ? "المنتجات والمواد" : "Products & supplies"}
              items={form.products}
              onChange={(arr) => set("products", arr)}
              placeholder={ar ? "مثال: محاقن" : "e.g. Syringes"}
            />
            <TagsField
              label={ar ? "تخصصات البيع" : "Sales specialties"}
              items={form.specialties}
              onChange={(arr) => set("specialties", arr)}
              placeholder={ar ? "مثال: مستلزمات مخبرية" : "e.g. Lab supplies"}
            />
            <TagsField
              label={ar ? "الشهادات والاعتمادات" : "Certifications"}
              items={form.certifications}
              onChange={(arr) => set("certifications", arr)}
              placeholder={ar ? "مثال: ISO 13485" : "e.g. ISO 13485"}
            />
          </CardContent>
        </Card>
      )}

      <div className="sticky bottom-2 z-10 flex justify-end">
        <Button onClick={onSave} disabled={saving} size="lg">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : t("save")}
        </Button>
      </div>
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
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={200}
      />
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
        <Button type="button" variant="outline" onClick={add}>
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

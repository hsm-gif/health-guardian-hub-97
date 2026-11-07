import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Save, FileText } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const Route = createFileRoute("/_authenticated/settings/prescription")({
  component: PrescriptionSettingsPage,
});

import { ClinicMap, getCurrentPosition } from "@/components/LazyClinicMap";

type FormState = {
  full_name: string;
  specialty: string;
  phone: string;
  clinic_name: string;
  clinic_address: string;
  prescription_header: string;
  prescription_footer: string;
  clinic_lat: number | null;
  clinic_lng: number | null;
};

const empty: FormState = {
  full_name: "",
  specialty: "",
  phone: "",
  clinic_name: "",
  clinic_address: "",
  prescription_header: "",
  prescription_footer: "",
  clinic_lat: null,
  clinic_lng: null,
};

function PrescriptionSettingsPage() {
  const { t, lang, dir } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(empty);
  const [saving, setSaving] = useState(false);

  const { data: profile } = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: async () => {
      if (!user) return null;
      const { data } = await supabase.from("profiles").select("*").eq("id", user.id).single();
      return data;
    },
    enabled: !!user,
  });

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name || "",
        specialty: profile.specialty || "",
        phone: profile.phone || "",
        clinic_name: profile.clinic_name || "",
        clinic_address: profile.clinic_address || "",
        prescription_header: profile.prescription_header || "",
        prescription_footer: profile.prescription_footer || "",
        clinic_lat: profile.clinic_lat ?? null,
        clinic_lng: profile.clinic_lng ?? null,
      });
    }
  }, [profile]);

  const update =
    (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update(form).eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error(t("error"));
      return;
    }
    toast.success(t("saved"));
    qc.invalidateQueries({ queryKey: ["profile", user.id] });
  };

  return (
    <div className="container mx-auto max-w-5xl px-4 py-6 space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <FileText className="h-6 w-6 text-primary" />
          {t("prescription_settings")}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">{t("prescription_settings_desc")}</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Form */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("doctor_info")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>{t("full_name")}</Label>
                <Input
                  aria-label={t("full_name")}
                  value={form.full_name}
                  onChange={update("full_name")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("specialty")}</Label>
                <Input
                  aria-label={t("specialty")}
                  value={form.specialty}
                  onChange={update("specialty")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("phone")}</Label>
                <Input aria-label={t("phone")} value={form.phone} onChange={update("phone")} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("clinic_info")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>{t("clinic_name")}</Label>
                <Input
                  aria-label={t("clinic_name")}
                  value={form.clinic_name}
                  onChange={update("clinic_name")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("clinic_address")}</Label>
                <Input
                  aria-label={t("clinic_address")}
                  value={form.clinic_address}
                  onChange={update("clinic_address")}
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t("clinic_location")}</Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      try {
                        const p = await getCurrentPosition();
                        setForm((f) => ({ ...f, clinic_lat: p.lat, clinic_lng: p.lng }));
                      } catch {
                        toast.error(t("error"));
                      }
                    }}
                  >
                    {t("use_my_location")}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">{t("set_clinic_location")}</p>
                <ClinicMap
                  value={
                    form.clinic_lat != null && form.clinic_lng != null
                      ? { lat: form.clinic_lat, lng: form.clinic_lng }
                      : null
                  }
                  onChange={(p) => setForm((f) => ({ ...f, clinic_lat: p.lat, clinic_lng: p.lng }))}
                  height={260}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("prescription_header")}</CardTitle>
              <CardDescription>{t("prescription_header_hint")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                aria-label={t("prescription_header")}
                rows={4}
                value={form.prescription_header}
                onChange={update("prescription_header")}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("prescription_footer")}</CardTitle>
              <CardDescription>{t("prescription_footer_hint")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Textarea
                aria-label={t("prescription_footer")}
                rows={4}
                value={form.prescription_footer}
                onChange={update("prescription_footer")}
              />
            </CardContent>
          </Card>

          <Button onClick={handleSave} disabled={saving} className="w-full">
            <Save className="h-4 w-4" />
            {saving ? t("loading") : t("save")}
          </Button>
        </div>

        {/* Preview */}
        <div className="lg:sticky lg:top-20 lg:self-start">
          <p className="text-sm font-semibold mb-2 text-muted-foreground">{t("preview")}</p>
          <div
            className="bg-white text-black shadow-xl border rounded p-6 text-sm"
            dir={dir}
            style={{ fontFamily: lang === "ar" ? "'Cairo', sans-serif" : "'Inter', sans-serif" }}
          >
            {form.prescription_header && (
              <div className="text-center text-xs whitespace-pre-line text-gray-600 mb-2">
                {form.prescription_header}
              </div>
            )}
            <div className="border-b-2 border-gray-800 pb-3 mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-base">{form.full_name || t("doctor")}</h2>
                {form.specialty && <p className="text-xs">{form.specialty}</p>}
              </div>
              <div className="text-end text-xs">
                {form.clinic_name && <p className="font-semibold">{form.clinic_name}</p>}
                {form.clinic_address && <p>{form.clinic_address}</p>}
                {form.phone && <p>{form.phone}</p>}
              </div>
            </div>
            <h3 className="text-center font-bold underline mb-3">{t("prescription")}</h3>
            <div className="text-xs text-muted-foreground italic text-center py-6">...</div>
            {form.prescription_footer && (
              <div className="border-t mt-6 pt-3 text-center text-xs whitespace-pre-line text-gray-600">
                {form.prescription_footer}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

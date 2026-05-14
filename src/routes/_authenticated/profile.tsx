import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, roles } = useAuth();
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [clinicName, setClinicName] = useState("");

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name,phone,specialty,clinic_name")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setFullName(data.full_name ?? "");
        setPhone(data.phone ?? "");
        setSpecialty(data.specialty ?? "");
        setClinicName(data.clinic_name ?? "");
      }
      setLoading(false);
    })();
  }, [user]);

  const onSave = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: fullName.trim() || null,
        phone: phone.trim() || null,
        specialty: specialty.trim() || null,
        clinic_name: clinicName.trim() || null,
      })
      .eq("id", user.id);
    setSaving(false);
    if (error) toast.error(error.message);
    else toast.success(t("save"));
  };

  if (loading) {
    return <div className="text-muted-foreground">{t("loading")}</div>;
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">{t("profile") || "Profil"}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{user?.email}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        {roles.map((r) => (
          <span
            key={r}
            className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary"
          >
            {r}
          </span>
        ))}
      </div>

      <div className="mt-8 space-y-4 rounded-xl border bg-card p-6">
        <Field
          label={t("full_name")}
          value={fullName}
          onChange={setFullName}
        />
        <Field label={t("phone")} value={phone} onChange={setPhone} />
        <Field
          label={t("specialty") || "Spécialité"}
          value={specialty}
          onChange={setSpecialty}
        />
        <Field
          label={t("clinic_name") || "Cabinet / Établissement"}
          value={clinicName}
          onChange={setClinicName}
        />
        <Button onClick={onSave} disabled={saving}>
          {saving ? "..." : t("save")}
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} />
    </div>
  );
}

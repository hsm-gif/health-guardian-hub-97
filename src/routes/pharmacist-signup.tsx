import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { AuthHeader } from "@/components/layout/PublicLayout";
import { WilayaSelect } from "@/components/common/WilayaSelect";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { signupPharmacist } from "@/lib/pharmacist-account.functions";

// Pharmacist sign-up (É5 / 3.5). The account opens no prescription until an
// admin verifies the documents sent from /verification.
export const Route = createFileRoute("/pharmacist-signup")({
  component: PharmacistSignupPage,
});

function PharmacistSignupPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const signupFn = useServerFn(signupPharmacist);
  const [form, setForm] = useState({
    pharmacyName: "",
    contactName: "",
    phone: "",
    licenseNumber: "",
    email: "",
    password: "",
    address: "",
  });
  const [wilaya, setWilaya] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm({ ...form, [k]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password.length < 8) return toast.error(t("password_too_short"));
    setLoading(true);
    try {
      await signupFn({
        data: {
          email: form.email.trim(),
          password: form.password,
          pharmacyName: form.pharmacyName.trim(),
          contactName: form.contactName.trim(),
          phone: form.phone.trim(),
          licenseNumber: form.licenseNumber.trim(),
          wilayaCode: wilaya,
          address: form.address.trim() || null,
        },
      });
      const { error } = await supabase.auth.signInWithPassword({
        email: form.email.trim(),
        password: form.password,
      });
      toast.success(t("pharma_signup_done"));
      navigate({ to: error ? "/login" : "/verification" });
    } catch (err) {
      const msg = err instanceof Response ? await err.text() : String(err);
      toast.error(msg || t("error"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen">
      <AuthHeader />
      <main className="container mx-auto px-4 py-12">
        <Card className="mx-auto max-w-2xl p-6">
          <h1 className="mb-2 text-2xl font-bold">{t("pharma_signup_title")}</h1>
          <p className="mb-2 text-sm text-muted-foreground">{t("pharma_signup_subtitle")}</p>
          <p className="mb-6 flex items-start gap-2 rounded-md bg-primary/5 p-3 text-sm">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            {t("pharma_signup_verification")}
          </p>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="pharmacyName">{t("pharma_name")} *</Label>
              <Input
                id="pharmacyName"
                required
                value={form.pharmacyName}
                onChange={set("pharmacyName")}
              />
            </div>
            <div>
              <Label htmlFor="contactName">{t("full_name")} *</Label>
              <Input
                id="contactName"
                required
                value={form.contactName}
                onChange={set("contactName")}
              />
            </div>
            <div>
              <Label htmlFor="licenseNumber">{t("pharma_license")} *</Label>
              <Input
                id="licenseNumber"
                required
                value={form.licenseNumber}
                onChange={set("licenseNumber")}
              />
            </div>
            <div>
              <Label htmlFor="phone">{t("phone")} *</Label>
              <Input id="phone" type="tel" required value={form.phone} onChange={set("phone")} />
            </div>
            <div>
              <Label htmlFor="wilaya">{t("wilaya_label")}</Label>
              <WilayaSelect id="wilaya" value={wilaya} onChange={setWilaya} />
            </div>
            <div>
              <Label htmlFor="email">{t("email")} *</Label>
              <Input id="email" type="email" required value={form.email} onChange={set("email")} />
            </div>
            <div>
              <Label htmlFor="password">{t("password")} *</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={set("password")}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="address">{t("address")}</Label>
              <Input id="address" value={form.address} onChange={set("address")} />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" className="w-full" disabled={loading}>
                {t("sign_up")}
              </Button>
            </div>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            {t("have_account")}{" "}
            <Link to="/login" className="text-primary underline">
              {t("login")}
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}

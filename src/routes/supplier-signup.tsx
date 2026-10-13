import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { AuthHeader } from "@/components/layout/PublicLayout";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { signupSupplier } from "@/lib/supplier-account.functions";

export const Route = createFileRoute("/supplier-signup")({
  component: SupplierSignupPage,
});

function SupplierSignupPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const signupFn = useServerFn(signupSupplier);

  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("DZ");
  const [address, setAddress] = useState("");
  const [website, setWebsite] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error(t("password_too_short"));
      return;
    }
    setLoading(true);
    try {
      await signupFn({
        data: {
          email: email.trim(),
          password,
          companyName: companyName.trim(),
          contactName: contactName.trim(),
          phone: phone.trim(),
          city: city.trim() || null,
          country: country.trim() || "DZ",
          address: address.trim() || null,
          website: website.trim() || null,
          category: category.trim() || null,
        },
      });
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signErr) {
        toast.success(t("saved"));
        navigate({ to: "/login" });
      } else {
        toast.success(t("saved"));
        navigate({ to: "/shop/manage" });
      }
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
          <h1 className="mb-2 text-2xl font-bold">
            Inscription fournisseur pharmaceutique
          </h1>
          <p className="mb-6 text-sm text-muted-foreground">
            Créez votre compte fournisseur pour publier vos produits
            pharmaceutiques et recevoir des commandes directement depuis la
            plateforme.
          </p>
          <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="companyName">Nom de la société *</Label>
              <Input
                id="companyName"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="contactName">{t("full_name")} *</Label>
              <Input
                id="contactName"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="phone">{t("phone")} *</Label>
              <Input
                id="phone"
                required
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="email">{t("email")} *</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="password">{t("password")} *</Label>
              <Input
                id="password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="category">Catégorie</Label>
              <Input
                id="category"
                placeholder="Médicaments, Matériel médical…"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="city">Ville</Label>
              <Input
                id="city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="country">Pays</Label>
              <Input
                id="country"
                maxLength={2}
                value={country}
                onChange={(e) => setCountry(e.target.value.toUpperCase())}
              />
            </div>
            <div>
              <Label htmlFor="website">Site web</Label>
              <Input
                id="website"
                type="url"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="address">Adresse</Label>
              <Textarea
                id="address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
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

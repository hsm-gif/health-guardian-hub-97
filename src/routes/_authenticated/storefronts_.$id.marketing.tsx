import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, Save, ArrowLeft, ShieldCheck } from "lucide-react";
import { updateMarketingSettings } from "@/lib/storefront-marketing.functions";

export const Route = createFileRoute("/_authenticated/storefronts_/$id/marketing")({
  component: MarketingPage,
});

type Form = {
  meta_pixel_id: string;
  meta_capi_token: string;
  google_ads_id: string;
  google_ads_conversion_label: string;
  ga4_measurement_id: string;
  tracking_consent_mode: "required" | "optional" | "disabled";
};

const blank: Form = {
  meta_pixel_id: "",
  meta_capi_token: "",
  google_ads_id: "",
  google_ads_conversion_label: "",
  ga4_measurement_id: "",
  tracking_consent_mode: "required",
};

function MarketingPage() {
  const { id } = useParams({ from: "/_authenticated/storefronts_/$id/marketing" });
  const save = useServerFn(updateMarketingSettings);
  const [form, setForm] = useState<Form>(blank);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from("storefronts")
      .select(
        "meta_pixel_id, meta_capi_token, google_ads_id, google_ads_conversion_label, ga4_measurement_id, tracking_consent_mode",
      )
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setForm({
            meta_pixel_id: (data as Record<string, string | null>).meta_pixel_id ?? "",
            meta_capi_token: (data as Record<string, string | null>).meta_capi_token ?? "",
            google_ads_id: (data as Record<string, string | null>).google_ads_id ?? "",
            google_ads_conversion_label:
              (data as Record<string, string | null>).google_ads_conversion_label ?? "",
            ga4_measurement_id: (data as Record<string, string | null>).ga4_measurement_id ?? "",
            tracking_consent_mode:
              ((data as Record<string, string | null>).tracking_consent_mode as Form["tracking_consent_mode"]) ?? "required",
          });
        }
        setLoading(false);
      });
  }, [id]);

  const onSave = async () => {
    setSaving(true);
    try {
      await save({
        data: {
          storefrontId: id,
          meta_pixel_id: form.meta_pixel_id || null,
          meta_capi_token: form.meta_capi_token || null,
          google_ads_id: form.google_ads_id || null,
          google_ads_conversion_label: form.google_ads_conversion_label || null,
          ga4_measurement_id: form.ga4_measurement_id || null,
          tracking_consent_mode: form.tracking_consent_mode,
        },
      });
      toast.success("Paramètres marketing enregistrés");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur (vérifiez les formats des IDs)");
    } finally {
      setSaving(false);
    }
  };

  const testPixel = async () => {
    const urls: Array<{ name: string; url: string }> = [];
    if (form.meta_pixel_id)
      urls.push({ name: "Meta", url: "https://connect.facebook.net/en_US/fbevents.js" });
    if (form.ga4_measurement_id || form.google_ads_id)
      urls.push({
        name: "Google",
        url: `https://www.googletagmanager.com/gtag/js?id=${form.ga4_measurement_id || form.google_ads_id}`,
      });
    if (urls.length === 0) return toast.info("Aucun pixel configuré");
    for (const u of urls) {
      try {
        await fetch(u.url, { method: "HEAD", mode: "no-cors" });
        toast.success(`${u.name} : script accessible`);
      } catch {
        toast.error(`${u.name} : injoignable`);
      }
    }
  };

  if (loading) return <Loader2 className="m-8 h-6 w-6 animate-spin" />;

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Marketing & Tracking</h1>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/storefronts/$id/edit" params={{ id }}>
            <ArrowLeft className="h-4 w-4" /> Retour à l'éditeur
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Meta (Facebook / Instagram)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>Meta Pixel ID</Label>
            <Input
              placeholder="123456789012345"
              value={form.meta_pixel_id}
              onChange={(e) => setForm({ ...form, meta_pixel_id: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">15-16 chiffres.</p>
          </div>
          <div>
            <Label>Meta Conversions API Token</Label>
            <Input
              type="password"
              placeholder="EAA…"
              value={form.meta_capi_token}
              onChange={(e) => setForm({ ...form, meta_capi_token: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">
              Améliore le matching iOS 14.5+ via events server-side.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Google Ads & Analytics</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div>
            <Label>GA4 Measurement ID</Label>
            <Input
              placeholder="G-XXXXXXXXXX"
              value={form.ga4_measurement_id}
              onChange={(e) => setForm({ ...form, ga4_measurement_id: e.target.value })}
            />
          </div>
          <div>
            <Label>Google Ads ID</Label>
            <Input
              placeholder="AW-123456789"
              value={form.google_ads_id}
              onChange={(e) => setForm({ ...form, google_ads_id: e.target.value })}
            />
          </div>
          <div>
            <Label>Google Ads Conversion Label</Label>
            <Input
              placeholder="abcDefGhiJkl"
              value={form.google_ads_conversion_label}
              onChange={(e) => setForm({ ...form, google_ads_conversion_label: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" /> Consentement RGPD
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Select
            value={form.tracking_consent_mode}
            onValueChange={(v) =>
              setForm({ ...form, tracking_consent_mode: v as Form["tracking_consent_mode"] })
            }
          >
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="required">Requis (bannière de consentement)</SelectItem>
              <SelectItem value="optional">Optionnel (chargement direct, opt-out)</SelectItem>
              <SelectItem value="disabled">Désactivé (aucun consentement demandé)</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2 pb-8">
        <Button variant="outline" onClick={testPixel}>Tester les pixels</Button>
        <Button onClick={onSave} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Enregistrer
        </Button>
      </div>
    </div>
  );
}

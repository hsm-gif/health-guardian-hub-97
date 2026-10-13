import { createFileRoute, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Loader2, Sparkles, Wand2, Upload, X } from "lucide-react";
import {
  upsertStorefront, getMyStorefront, generateCopy, enhanceProductImage,
} from "@/lib/storefronts.functions";

export const Route = createFileRoute("/_authenticated/storefronts_/$id/edit")({
  component: EditorPage,
});

type FormState = {
  id?: string;
  kind: "product" | "service";
  title: string;
  subtitle: string;
  description_md: string;
  benefits: string[];
  faq: Array<{ q: string; a: string }>;
  hero_image_url: string;
  gallery: string[];
  template: "classic" | "bold" | "clinical" | "pharma" | "minimal";
  price_cents: number;
  currency: string;
  stock: number | null;
  service_duration_minutes: number | null;
  service_location: "in_clinic" | "home_visit" | "online" | null;
  audience: string[];
  payment_methods: Array<"on_site" | "bank_transfer" | "stripe" | "chargily">;
  bank_details: { bank?: string; iban?: string; account_name?: string; notes?: string };
  seo: { meta_title?: string; meta_description?: string };
  status: "draft" | "published" | "archived";
};

const blank: FormState = {
  kind: "product",
  title: "",
  subtitle: "",
  description_md: "",
  benefits: [],
  faq: [],
  hero_image_url: "",
  gallery: [],
  template: "classic",
  price_cents: 0,
  currency: "DZD",
  stock: null,
  service_duration_minutes: null,
  service_location: null,
  audience: [],
  payment_methods: ["on_site"],
  bank_details: {},
  seo: {},
  status: "draft",
};

function EditorPage() {
  const { id } = useParams({ from: "/_authenticated/storefronts_/$id/edit" }) as { id: string };
  const navigate = useNavigate();
  const { user } = useAuth();
  const get = useServerFn(getMyStorefront);
  const save = useServerFn(upsertStorefront);
  const aiCopy = useServerFn(generateCopy);
  const aiImg = useServerFn(enhanceProductImage);

  const [form, setForm] = useState<FormState>(blank);
  const [loading, setLoading] = useState(id !== "new");
  const [saving, setSaving] = useState(false);
  const [aiBrief, setAiBrief] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgVariants, setImgVariants] = useState<string[]>([]);

  useEffect(() => {
    if (id === "new") return;
    get({ data: { id } })
      .then((r) => {
        const s = r.storefront as Record<string, unknown>;
        setForm({
          id: s.id as string,
          kind: s.kind as "product" | "service",
          title: (s.title as string) ?? "",
          subtitle: (s.subtitle as string) ?? "",
          description_md: (s.description_md as string) ?? "",
          benefits: (s.benefits as string[]) ?? [],
          faq: (s.faq as Array<{ q: string; a: string }>) ?? [],
          hero_image_url: (s.hero_image_url as string) ?? "",
          gallery: (s.gallery as string[]) ?? [],
          template: (s.template as FormState["template"]) ?? "classic",
          price_cents: (s.price_cents as number) ?? 0,
          currency: (s.currency as string) ?? "DZD",
          stock: (s.stock as number | null) ?? null,
          service_duration_minutes: (s.service_duration_minutes as number | null) ?? null,
          service_location: (s.service_location as FormState["service_location"]) ?? null,
          audience: (s.audience as string[]) ?? [],
          payment_methods: ((s.payment_methods as FormState["payment_methods"]) ?? ["on_site"]),
          bank_details: (s.bank_details as FormState["bank_details"]) ?? {},
          seo: (s.seo as FormState["seo"]) ?? {},
          status: (s.status as FormState["status"]) ?? "draft",
        });
      })
      .catch(() => toast.error("Boutique introuvable"))
      .finally(() => setLoading(false));
  }, [id]);

  const onPickImage = async (file: File) => {
    if (!user) return;
    const path = `${user.id}/upload-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9.\-_]/g, "")}`;
    const { error } = await supabase.storage.from("storefront-media").upload(path, file);
    if (error) return toast.error(error.message);
    const { data: pub } = supabase.storage.from("storefront-media").getPublicUrl(path);
    setForm((f) => ({ ...f, hero_image_url: pub.publicUrl }));
  };

  const onEnhance = async () => {
    if (!form.hero_image_url) return toast.error("Téléversez une image d'abord");
    setImgBusy(true);
    try {
      const r = await aiImg({
        data: { storefrontId: form.id, imageUrl: form.hero_image_url, variants: 3 },
      });
      setImgVariants(r.variants);
      toast.success("Variantes générées");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erreur IA image");
    } finally {
      setImgBusy(false);
    }
  };

  const onGenerateCopy = async () => {
    if (!aiBrief.trim()) return toast.error("Décrivez votre offre");
    setAiBusy(true);
    try {
      const r = await aiCopy({
        data: {
          kind: form.kind,
          brief: aiBrief,
          audience: form.audience as Array<"patient" | "doctor" | "clinic" | "lab">,
          language: "fr",
          storefrontId: form.id,
        },
      });
      setForm((f) => ({
        ...f,
        title: r.copy.title,
        subtitle: r.copy.subtitle,
        description_md: r.copy.description_md,
        benefits: r.copy.benefits,
        faq: r.copy.faq,
        seo: r.copy.seo,
      }));
      toast.success("Contenu généré");
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erreur IA");
    } finally {
      setAiBusy(false);
    }
  };

  const onSave = async (publish?: boolean) => {
    setSaving(true);
    try {
      const r = await save({
        data: {
          ...form,
          id: form.id,
          status: publish ? "published" : form.status,
          hero_image_url: form.hero_image_url || null,
          subtitle: form.subtitle || null,
          description_md: form.description_md || null,
          stock: form.kind === "product" ? form.stock : null,
          service_duration_minutes: form.kind === "service" ? form.service_duration_minutes : null,
          service_location: form.kind === "service" ? form.service_location : null,
          audience: form.audience as Array<"patient" | "doctor" | "clinic" | "lab">,
          theme: {},
          gallery: form.gallery,
        },
      });
      toast.success(publish ? "Boutique publiée" : "Enregistré");
      const newId = (r.storefront as { id: string }).id;
      if (id === "new") navigate({ to: "/storefronts/$id/edit", params: { id: newId } });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Loader2 className="m-8 h-6 w-6 animate-spin" />;

  return (
    <div className="container mx-auto max-w-3xl space-y-4 p-4">
      <h1 className="text-2xl font-bold">
        {id === "new" ? "Nouvelle boutique" : "Éditer la boutique"}
      </h1>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Label>Type :</Label>
            <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as "product" | "service" })}>
              <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="product">Produit</SelectItem>
                <SelectItem value="service">Service</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-primary" /> Génération IA du contenu
          </div>
          <Textarea
            placeholder="Décrivez votre offre en quelques phrases (ex : consultation de cardiologie à Alger, première séance d'évaluation, 45 min)."
            value={aiBrief}
            onChange={(e) => setAiBrief(e.target.value)}
            rows={3}
          />
          <Button onClick={onGenerateCopy} disabled={aiBusy}>
            {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            Générer titre + description + FAQ
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Upload className="h-4 w-4 text-primary" /> Visuel principal
          </div>
          {form.hero_image_url && (
            <img src={form.hero_image_url} alt="" className="h-40 rounded object-cover" />
          )}
          <Input type="file" accept="image/*" onChange={(e) => {
            const f = e.target.files?.[0]; if (f) onPickImage(f);
          }} />
          <Button onClick={onEnhance} disabled={imgBusy || !form.hero_image_url} variant="outline">
            {imgBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Améliorer avec l'IA (3 variantes)
          </Button>
          {imgVariants.length > 0 && (
            <div className="grid grid-cols-3 gap-2">
              {imgVariants.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setForm({ ...form, hero_image_url: u })}
                  className={`overflow-hidden rounded border-2 ${form.hero_image_url === u ? "border-primary" : "border-transparent"}`}
                >
                  <img src={u} alt="" className="h-24 w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div>
            <Label>Titre</Label>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div>
            <Label>Sous-titre</Label>
            <Input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} />
          </div>
          <div>
            <Label>Description (markdown)</Label>
            <Textarea
              rows={6}
              value={form.description_md}
              onChange={(e) => setForm({ ...form, description_md: e.target.value })}
            />
          </div>
          <div>
            <Label>Bénéfices (un par ligne)</Label>
            <Textarea
              rows={4}
              value={form.benefits.join("\n")}
              onChange={(e) => setForm({ ...form, benefits: e.target.value.split("\n").filter(Boolean) })}
            />
          </div>
          {form.faq.length > 0 && (
            <div className="space-y-2">
              <Label>FAQ générée</Label>
              {form.faq.map((q, i) => (
                <Card key={i} className="bg-muted/30">
                  <CardContent className="space-y-1 p-3 text-sm">
                    <Input
                      value={q.q}
                      onChange={(e) => {
                        const next = [...form.faq];
                        next[i] = { ...q, q: e.target.value };
                        setForm({ ...form, faq: next });
                      }}
                    />
                    <Textarea
                      rows={2}
                      value={q.a}
                      onChange={(e) => {
                        const next = [...form.faq];
                        next[i] = { ...q, a: e.target.value };
                        setForm({ ...form, faq: next });
                      }}
                    />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid grid-cols-2 gap-3 p-4">
          <div>
            <Label>Prix (DZD)</Label>
            <Input
              type="number"
              value={form.price_cents / 100}
              onChange={(e) => setForm({ ...form, price_cents: Math.round(Number(e.target.value || 0) * 100) })}
            />
          </div>
          {form.kind === "product" ? (
            <div>
              <Label>Stock</Label>
              <Input
                type="number"
                value={form.stock ?? ""}
                onChange={(e) => setForm({ ...form, stock: e.target.value ? Number(e.target.value) : null })}
              />
            </div>
          ) : (
            <>
              <div>
                <Label>Durée (min)</Label>
                <Input
                  type="number"
                  value={form.service_duration_minutes ?? ""}
                  onChange={(e) => setForm({ ...form, service_duration_minutes: e.target.value ? Number(e.target.value) : null })}
                />
              </div>
              <div className="col-span-2">
                <Label>Lieu</Label>
                <Select
                  value={form.service_location ?? ""}
                  onValueChange={(v) => setForm({ ...form, service_location: v as FormState["service_location"] })}
                >
                  <SelectTrigger><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="in_clinic">En cabinet</SelectItem>
                    <SelectItem value="home_visit">À domicile</SelectItem>
                    <SelectItem value="online">En ligne</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2 p-4">
          <Label>Audience cible</Label>
          <div className="flex flex-wrap gap-1.5">
            {(["patient", "doctor", "clinic", "lab"] as const).map((a) => (
              <Badge
                key={a}
                variant={form.audience.includes(a) ? "default" : "outline"}
                className="cursor-pointer"
                onClick={() =>
                  setForm({
                    ...form,
                    audience: form.audience.includes(a)
                      ? form.audience.filter((x) => x !== a)
                      : [...form.audience, a],
                  })
                }
              >
                {a}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          <Label>Moyens de paiement acceptés</Label>
          {(["on_site", "bank_transfer", "chargily"] as const).map((m) => (
            <div key={m} className="flex items-center justify-between">
              <span className="text-sm">
                {m === "on_site"
                  ? "Paiement sur place / à la livraison"
                  : m === "bank_transfer"
                    ? "Virement bancaire / BaridiMob (preuve)"
                    : "Carte Edahabia / CIB en ligne (Chargily)"}
              </span>
              <Switch
                checked={form.payment_methods.includes(m)}
                onCheckedChange={(v) =>
                  setForm({
                    ...form,
                    payment_methods: v
                      ? Array.from(new Set([...form.payment_methods, m]))
                      : form.payment_methods.filter((x) => x !== m),
                  })
                }
              />
            </div>
          ))}
          {form.payment_methods.includes("bank_transfer") && (
            <div className="space-y-2 rounded border bg-muted/30 p-3">
              <Input
                placeholder="Banque (ex : CPA Algérie)"
                value={form.bank_details.bank ?? ""}
                onChange={(e) => setForm({ ...form, bank_details: { ...form.bank_details, bank: e.target.value } })}
              />
              <Input
                placeholder="IBAN / RIB"
                value={form.bank_details.iban ?? ""}
                onChange={(e) => setForm({ ...form, bank_details: { ...form.bank_details, iban: e.target.value } })}
              />
              <Input
                placeholder="Titulaire du compte"
                value={form.bank_details.account_name ?? ""}
                onChange={(e) => setForm({ ...form, bank_details: { ...form.bank_details, account_name: e.target.value } })}
              />
            </div>
          )}
        </CardContent>
      </Card>

      <div className="flex justify-end gap-2 pb-8">
        <Button variant="outline" onClick={() => onSave(false)} disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Enregistrer brouillon
        </Button>
        <Button onClick={() => onSave(true)} disabled={saving || !form.title}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" />} Publier
        </Button>
      </div>
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Plus, Trash2, ImagePlus } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/ads")({
  component: AdminAdsPage,
});

type Ad = {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  media_type: string;
  link_url: string | null;
  active: boolean;
  weight: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

function AdminAdsPage() {
  const { user, roles } = useAuth();
  const isAdmin = roles.includes("clinic_admin");
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    media_url: "",
    media_type: "image",
    link_url: "",
    weight: 1,
  });

  const reload = async () => {
    const { data } = await supabase
      .from("platform_ads")
      .select("*")
      .order("created_at", { ascending: false });
    setAds((data ?? []) as Ad[]);
    setLoading(false);
  };

  useEffect(() => {
    if (isAdmin) reload();
    else setLoading(false);
  }, [isAdmin]);

  const uploadMedia = async (file: File) => {
    if (!user) return;
    setUploading(true);
    const path = `${user.id}/${Date.now()}-${file.name}`;
    const { error } = await supabase.storage.from("social-media").upload(path, file);
    if (error) {
      toast.error(error.message);
      setUploading(false);
      return;
    }
    const { data } = supabase.storage.from("social-media").getPublicUrl(path);
    setForm((f) => ({
      ...f,
      media_url: data.publicUrl,
      media_type: file.type.startsWith("video") ? "video" : "image",
    }));
    setUploading(false);
  };

  const submit = async () => {
    if (!user || !form.title || !form.media_url) {
      toast.error("Titre et média requis");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("platform_ads").insert({
      title: form.title,
      description: form.description || null,
      media_url: form.media_url,
      media_type: form.media_type,
      link_url: form.link_url || null,
      weight: form.weight,
      created_by: user.id,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Publicité créée");
    setOpen(false);
    setForm({ title: "", description: "", media_url: "", media_type: "image", link_url: "", weight: 1 });
    reload();
  };

  const toggleActive = async (ad: Ad) => {
    await supabase.from("platform_ads").update({ active: !ad.active }).eq("id", ad.id);
    reload();
  };
  const remove = async (id: string) => {
    if (!confirm("Supprimer cette publicité ?")) return;
    await supabase.from("platform_ads").delete().eq("id", id);
    reload();
  };

  if (!isAdmin) {
    return (
      <div className="container mx-auto py-12 text-center text-muted-foreground">
        Accès réservé aux administrateurs
      </div>
    );
  }

  if (loading) {
    return (
      <div className="container mx-auto py-12">
        <Loader2 className="mx-auto h-8 w-8 animate-spin" />
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Publicités plateforme</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" /> Nouvelle pub
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Créer une publicité</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Titre</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div>
                <Label>Média (image ou vidéo)</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => e.target.files?.[0] && uploadMedia(e.target.files[0])}
                  />
                  {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                </div>
                {form.media_url && (
                  <div className="mt-2 text-xs text-muted-foreground truncate">{form.media_url}</div>
                )}
              </div>
              <div>
                <Label>Lien (optionnel)</Label>
                <Input
                  placeholder="https://..."
                  value={form.link_url}
                  onChange={(e) => setForm({ ...form, link_url: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>Type</Label>
                  <Select
                    value={form.media_type}
                    onValueChange={(v) => setForm({ ...form, media_type: v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="image">Image</SelectItem>
                      <SelectItem value="video">Vidéo</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Poids</Label>
                  <Input
                    type="number"
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })}
                  />
                </div>
              </div>
              <Button className="w-full" onClick={submit} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Créer
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ads.length === 0 && (
          <div className="col-span-full text-center text-muted-foreground">
            Aucune publicité
          </div>
        )}
        {ads.map((ad) => (
          <Card key={ad.id}>
            <CardContent className="space-y-3 p-3">
              {ad.media_type === "video" ? (
                <video
                  src={ad.media_url}
                  className="aspect-video w-full rounded-md object-cover"
                  controls
                  muted
                />
              ) : (
                <img
                  src={ad.media_url}
                  alt={ad.title}
                  className="aspect-video w-full rounded-md object-cover"
                />
              )}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{ad.title}</div>
                  {ad.description && (
                    <div className="line-clamp-2 text-xs text-muted-foreground">
                      {ad.description}
                    </div>
                  )}
                </div>
                <Badge variant={ad.active ? "default" : "secondary"}>
                  {ad.active ? "actif" : "inactif"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch checked={ad.active} onCheckedChange={() => toggleActive(ad)} />
                  Poids: {ad.weight}
                </div>
                <Button size="sm" variant="ghost" onClick={() => remove(ad.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

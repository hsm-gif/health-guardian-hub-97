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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useI18n, fmt } from "@/lib/i18n";
import type { PlatformAd } from "./types";

// Role codes as stored (technical values, not interface text).
const ROLE_CODES_EXAMPLE = "doctor, patient";

export function PlatformAdsTab() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [ads, setAds] = useState<PlatformAd[]>([]);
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
    priority: 0,
    target_roles: "",
    target_cities: "",
    target_keywords: "",
  });

  const reload = async () => {
    const { data } = await supabase
      .from("platform_ads")
      .select("*")
      .order("created_at", { ascending: false });
    setAds((data ?? []) as PlatformAd[]);
    setLoading(false);
  };
  useEffect(() => {
    reload();
  }, []);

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
      toast.error(t("ads_title_media_required"));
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
      priority: form.priority,
      target_roles: form.target_roles
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      target_cities: form.target_cities
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      target_keywords: form.target_keywords
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      created_by: user.id,
    });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(t("ads_created"));
    setOpen(false);
    setForm({
      title: "",
      description: "",
      media_url: "",
      media_type: "image",
      link_url: "",
      weight: 1,
      priority: 0,
      target_roles: "",
      target_cities: "",
      target_keywords: "",
    });
    reload();
  };

  const toggleActive = async (ad: PlatformAd) => {
    await supabase.from("platform_ads").update({ active: !ad.active }).eq("id", ad.id);
    reload();
  };
  const remove = async (id: string) => {
    if (!confirm(t("ads_confirm_delete"))) return;
    await supabase.from("platform_ads").delete().eq("id", id);
    reload();
  };

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" /> {t("ads_new")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("ads_create_title")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("admin_help_title_field")}</Label>
                <Input
                  aria-label={t("admin_help_title_field")}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("description")}</Label>
                <Textarea
                  aria-label={t("description")}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("ads_media")}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => e.target.files?.[0] && uploadMedia(e.target.files[0])}
                  />
                  {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                </div>
                {form.media_url && (
                  <div className="mt-2 truncate text-xs text-muted-foreground">
                    {form.media_url}
                  </div>
                )}
              </div>
              <div>
                <Label>{t("common_link")}</Label>
                <Input
                  aria-label={t("common_link")}
                  placeholder="https://..."
                  value={form.link_url}
                  onChange={(e) => setForm({ ...form, link_url: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <Label>{t("type")}</Label>
                  <Select
                    value={form.media_type}
                    onValueChange={(v) => setForm({ ...form, media_type: v })}
                  >
                    <SelectTrigger aria-label={t("type")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="image">{t("grp_image")}</SelectItem>
                      <SelectItem value="video">{t("reel_default_title")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("ads_weight")}</Label>
                  <Input
                    aria-label={t("ads_weight")}
                    type="number"
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("task_priority")}</Label>
                  <Input
                    aria-label={t("task_priority")}
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div>
                <Label>{t("ads_roles")}</Label>
                <Input
                  aria-label={t("ads_roles")}
                  placeholder={ROLE_CODES_EXAMPLE}
                  value={form.target_roles}
                  onChange={(e) => setForm({ ...form, target_roles: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("ads_cities")}</Label>
                <Input
                  aria-label={t("ads_cities")}
                  placeholder={t("sp_cities_placeholder")}
                  value={form.target_cities}
                  onChange={(e) => setForm({ ...form, target_cities: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("ads_keywords")}</Label>
                <Input
                  aria-label={t("ads_keywords")}
                  placeholder={t("sp_keywords_placeholder")}
                  value={form.target_keywords}
                  onChange={(e) => setForm({ ...form, target_keywords: e.target.value })}
                />
              </div>
              <Button className="w-full" onClick={submit} disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("common_create")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ads.length === 0 && (
          <div className="col-span-full text-center text-muted-foreground">{t("ads_none")}</div>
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
              {(ad.target_roles?.length || ad.target_cities?.length) && (
                <div className="flex flex-wrap gap-1">
                  {ad.target_roles?.map((r) => (
                    <Badge key={r} variant="outline" className="text-[10px]">
                      {r}
                    </Badge>
                  ))}
                  {ad.target_cities?.map((c) => (
                    <Badge key={c} variant="outline" className="text-[10px]">
                      📍 {c}
                    </Badge>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Switch
                    aria-label={t("active")}
                    checked={ad.active}
                    onCheckedChange={() => toggleActive(ad)}
                  />
                  {fmt(t("ads_priority_weight"), { p: ad.priority, w: ad.weight })}
                </div>
                <Button
                  aria-label={t("delete")}
                  size="sm"
                  variant="ghost"
                  onClick={() => remove(ad.id)}
                >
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

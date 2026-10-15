import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { adminListSponsored, adminDecideSponsored, adminGetProofUrl } from "@/lib/ads.functions";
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
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Loader2, Plus, Trash2, CheckCircle2, XCircle, ExternalLink, FileText } from "lucide-react";
import { SmartCombobox } from "@/components/common/SmartCombobox";
import { CURRENCY_OPTIONS } from "@/hooks/use-distinct-values";
import { useI18n, fmt } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/admin/ads")({
  component: AdminAdsPage,
});

function AdminAdsPage() {
  const { t } = useI18n();
  const { isPlatformAdmin } = useAuth();

  if (!isPlatformAdmin) {
    return (
      <div className="container mx-auto py-12 text-center text-muted-foreground">
        {t("ads_admin_only")}
      </div>
    );
  }

  return (
    <div className="container mx-auto space-y-6 py-6">
      <div>
        <h1 className="text-2xl font-bold">{t("adm_tile_ads")}</h1>
        <p className="text-sm text-muted-foreground">{t("ads_subtitle")}</p>
      </div>

      <Tabs defaultValue="platform" className="space-y-4">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="platform">{t("disp_ads")}</TabsTrigger>
          <TabsTrigger value="sponsored">{t("ads_sponsored_posts")}</TabsTrigger>
          <TabsTrigger value="packages">{t("ads_packages")}</TabsTrigger>
          <TabsTrigger value="playlists">{t("ads_waiting_rooms")}</TabsTrigger>
          <TabsTrigger value="stats">{t("nav_analytics")}</TabsTrigger>
        </TabsList>

        <TabsContent value="platform">
          <PlatformAdsTab />
        </TabsContent>
        <TabsContent value="sponsored">
          <SponsoredTab />
        </TabsContent>
        <TabsContent value="packages">
          <PackagesTab />
        </TabsContent>
        <TabsContent value="playlists">
          <PlaylistsTab />
        </TabsContent>
        <TabsContent value="stats">
          <StatsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ============ Platform Ads Tab ============
type PlatformAd = {
  id: string;
  title: string;
  description: string | null;
  media_url: string;
  media_type: string;
  link_url: string | null;
  active: boolean;
  weight: number;
  priority: number;
  status: string;
  target_roles: string[];
  target_cities: string[];
  target_keywords: string[];
};

function PlatformAdsTab() {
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
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("description")}</Label>
                <Textarea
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
                    <SelectTrigger>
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
                    type="number"
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("task_priority")}</Label>
                  <Input
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                  />
                </div>
              </div>
              <div>
                <Label>{t("ads_roles")}</Label>
                <Input
                  placeholder="doctor, patient"
                  value={form.target_roles}
                  onChange={(e) => setForm({ ...form, target_roles: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("ads_cities")}</Label>
                <Input
                  placeholder={t("sp_cities_placeholder")}
                  value={form.target_cities}
                  onChange={(e) => setForm({ ...form, target_cities: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("ads_keywords")}</Label>
                <Input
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
                  <Switch checked={ad.active} onCheckedChange={() => toggleActive(ad)} />P
                  {ad.priority} · w{ad.weight}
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

// ============ Sponsored Posts Tab ============
function SponsoredTab() {
  const { t } = useI18n();
  const listFn = useServerFn(adminListSponsored);
  const decideFn = useServerFn(adminDecideSponsored);
  const proofFn = useServerFn(adminGetProofUrl);
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = () => {
    setLoading(true);
    listFn({})
      .then((r) => {
        setItems(r.items ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };
  useEffect(() => {
    reload();
  }, []);

  const decide = async (id: string, action: "approve" | "reject") => {
    setBusy(id);
    try {
      const reason = action === "reject" ? prompt(t("ads_reject_reason")) || "" : undefined;
      await decideFn({ data: { sponsored_post_id: id, action, rejection_reason: reason } });
      toast.success(action === "approve" ? t("ads_post_activated") : t("cps_rejected"));
      reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("error"));
    } finally {
      setBusy(null);
    }
  };

  const openProof = async (path: string) => {
    try {
      const { url } = await proofFn({ data: { path } });
      if (url) window.open(url, "_blank");
    } catch {
      toast.error(t("ads_proof_failed"));
    }
  };

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <div className="text-center text-muted-foreground">{t("ads_no_requests")}</div>
      )}
      {items.map((sp) => {
        const order = (sp.ad_orders ?? [])[0];
        const post = sp.social_posts;
        return (
          <Card key={sp.id}>
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    sp.status === "active"
                      ? "default"
                      : sp.status === "pending_review"
                        ? "secondary"
                        : sp.status === "rejected"
                          ? "destructive"
                          : "outline"
                  }
                >
                  {statusLabel(t, sp.status)}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {fmt(t("ads_package_line"), {
                    amount: `${sp.budget_amount} ${sp.currency}`,
                    views: sp.impressions_paid,
                  })}
                </span>
              </div>
              {post && (
                <div className="rounded-md border bg-muted/30 p-3 text-sm">
                  {post.image_url && (
                    <img src={post.image_url} alt="" className="mb-2 max-h-32 rounded" />
                  )}
                  <div className="line-clamp-3 whitespace-pre-wrap">{post.content}</div>
                </div>
              )}
              {(sp.target_roles?.length ||
                sp.target_cities?.length ||
                sp.target_keywords?.length) && (
                <div className="flex flex-wrap gap-1 text-xs">
                  {sp.target_roles?.map((r: string) => (
                    <Badge key={r} variant="outline">
                      {r}
                    </Badge>
                  ))}
                  {sp.target_cities?.map((c: string) => (
                    <Badge key={c} variant="outline">
                      📍 {c}
                    </Badge>
                  ))}
                  {sp.target_keywords?.map((k: string) => (
                    <Badge key={k} variant="outline">
                      #{k}
                    </Badge>
                  ))}
                </div>
              )}
              {order && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted-foreground">
                    {fmt(t("ads_order_line"), {
                      status: statusLabel(t, order.status),
                      provider: order.provider,
                    })}
                  </span>
                  {order.payment_proof_path && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openProof(order.payment_proof_path)}
                    >
                      <FileText className="h-3 w-3" /> {t("so_proof")}
                    </Button>
                  )}
                </div>
              )}
              {sp.rejection_reason && (
                <div className="text-xs text-destructive">
                  {t("ui_reason")} {sp.rejection_reason}
                </div>
              )}
              {(sp.status === "pending_review" || sp.status === "pending_payment") && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    disabled={busy === sp.id}
                    onClick={() => decide(sp.id, "approve")}
                  >
                    <CheckCircle2 className="h-4 w-4" /> {t("approve")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy === sp.id}
                    onClick={() => decide(sp.id, "reject")}
                  >
                    <XCircle className="h-4 w-4" /> {t("common_reject")}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ============ Packages Tab ============
type Pkg = {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  impressions: number;
  price: number;
  currency: string;
  active: boolean;
  sort_order: number;
};

function PackagesTab() {
  const { t } = useI18n();
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    duration_days: 7,
    impressions: 1000,
    price: 2000,
    currency: "DZD",
    sort_order: 0,
  });

  const reload = async () => {
    const { data } = await supabase.from("ad_packages").select("*").order("sort_order");
    setPkgs((data ?? []) as Pkg[]);
    setLoading(false);
  };
  useEffect(() => {
    reload();
  }, []);

  const submit = async () => {
    const { error } = await supabase.from("ad_packages").insert({
      name: form.name,
      description: form.description || null,
      duration_days: form.duration_days,
      impressions: form.impressions,
      price: form.price,
      currency: form.currency,
      sort_order: form.sort_order,
    });
    if (error) return toast.error(error.message);
    toast.success(t("ads_package_created"));
    setOpen(false);
    reload();
  };

  const toggle = async (p: Pkg) => {
    await supabase.from("ad_packages").update({ active: !p.active }).eq("id", p.id);
    reload();
  };
  const remove = async (id: string) => {
    if (!confirm(t("sm_confirm_delete"))) return;
    await supabase.from("ad_packages").delete().eq("id", id);
    reload();
  };

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4" /> {t("sp_package")}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t("ads_new_package")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("common_name")}</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div>
                <Label>{t("description")}</Label>
                <Textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>{t("ads_duration_days")}</Label>
                  <Input
                    type="number"
                    value={form.duration_days}
                    onChange={(e) => setForm({ ...form, duration_days: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("ads_views_included")}</Label>
                  <Input
                    type="number"
                    value={form.impressions}
                    onChange={(e) => setForm({ ...form, impressions: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("common_price")}</Label>
                  <Input
                    type="number"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <Label>{t("currency")}</Label>
                  <SmartCombobox
                    value={form.currency}
                    onChange={(v) => setForm({ ...form, currency: v })}
                    options={CURRENCY_OPTIONS.map((c) => ({ value: c }))}
                    allowFreeText={false}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button onClick={submit}>{t("rfq_create")}</Button>
              </DialogFooter>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pkgs.map((p) => (
          <Card key={p.id}>
            <CardContent className="space-y-2 p-4">
              <div className="flex items-center justify-between">
                <div className="font-semibold">{p.name}</div>
                <Badge variant={p.active ? "default" : "secondary"}>
                  {p.active ? "actif" : "inactif"}
                </Badge>
              </div>
              {p.description && <p className="text-xs text-muted-foreground">{p.description}</p>}
              <div className="text-2xl font-bold">
                {p.price.toLocaleString()} {p.currency}
              </div>
              <div className="text-xs text-muted-foreground">
                {fmt(t("sp_days_views"), {
                  days: p.duration_days,
                  views: p.impressions.toLocaleString(),
                })}
              </div>
              <div className="flex items-center justify-between pt-2">
                <Switch checked={p.active} onCheckedChange={() => toggle(p)} />
                <Button size="sm" variant="ghost" onClick={() => remove(p.id)}>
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

// ============ Playlists Tab ============
type Playlist = {
  id: string;
  name: string;
  slug: string | null;
  clinic_id: string | null;
  transition: string;
  loop: boolean;
  active: boolean;
};
type PlaylistItem = { id: string; ad_id: string; position: number; duration_seconds: number };

function PlaylistsTab() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [availableAds, setAvailableAds] = useState<{ id: string; title: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", slug: "", transition: "fade" });

  const reload = async () => {
    const { data } = await supabase
      .from("waiting_room_playlists")
      .select("*")
      .order("created_at", { ascending: false });
    setPlaylists((data ?? []) as Playlist[]);
    setLoading(false);
  };
  const reloadItems = async (pid: string) => {
    const { data } = await supabase
      .from("waiting_room_playlist_items")
      .select("*")
      .eq("playlist_id", pid)
      .order("position");
    setItems((data ?? []) as PlaylistItem[]);
  };
  useEffect(() => {
    reload();
  }, []);
  useEffect(() => {
    if (selected) reloadItems(selected);
    supabase
      .from("platform_ads")
      .select("id,title")
      .eq("active", true)
      .then(({ data }) => setAvailableAds(data ?? []));
  }, [selected]);

  const create = async () => {
    if (!user || !form.name) return toast.error(t("sm_name_required"));
    const { error } = await supabase.from("waiting_room_playlists").insert({
      name: form.name,
      slug: form.slug || null,
      transition: form.transition,
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success(t("ads_playlist_created"));
    setOpen(false);
    reload();
  };

  const addItem = async (adId: string) => {
    if (!selected) return;
    const pos = items.length;
    const { error } = await supabase.from("waiting_room_playlist_items").insert({
      playlist_id: selected,
      ad_id: adId,
      position: pos,
      duration_seconds: 8,
    });
    if (error) return toast.error(error.message);
    reloadItems(selected);
  };

  const removeItem = async (id: string) => {
    await supabase.from("waiting_room_playlist_items").delete().eq("id", id);
    if (selected) reloadItems(selected);
  };

  const move = async (idx: number, dir: -1 | 1) => {
    const a = items[idx],
      b = items[idx + dir];
    if (!a || !b) return;
    await Promise.all([
      supabase.from("waiting_room_playlist_items").update({ position: b.position }).eq("id", a.id),
      supabase.from("waiting_room_playlist_items").update({ position: a.position }).eq("id", b.id),
    ]);
    if (selected) reloadItems(selected);
  };

  const togglePlaylist = async (p: Playlist) => {
    await supabase.from("waiting_room_playlists").update({ active: !p.active }).eq("id", p.id);
    reload();
  };

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  return (
    <div className="grid gap-4 md:grid-cols-[1fr,2fr]">
      <Card>
        <CardContent className="space-y-2 p-4">
          <div className="flex items-center justify-between">
            <div className="font-semibold">{t("ads_playlists")}</div>
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t("ads_new_playlist")}</DialogTitle>
                </DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>{t("common_name")}</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>{t("ads_playlist_slug")}</Label>
                    <Input
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      placeholder="default"
                    />
                  </div>
                  <div>
                    <Label>{t("ads_transition")}</Label>
                    <Select
                      value={form.transition}
                      onValueChange={(v) => setForm({ ...form, transition: v })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fade">{t("ads_fade")}</SelectItem>
                        <SelectItem value="slide">{t("ads_slide")}</SelectItem>
                        <SelectItem value="none">{t("common_none_f")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button onClick={create} className="w-full">
                    {t("rfq_create")}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
          {playlists.length === 0 && (
            <p className="text-xs text-muted-foreground">{t("ads_no_playlist")}</p>
          )}
          {playlists.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelected(p.id)}
              className={`flex w-full items-center justify-between rounded-md border p-2 text-start text-sm ${selected === p.id ? "border-primary bg-primary/5" : ""}`}
            >
              <div className="min-w-0">
                <div className="truncate font-medium">{p.name}</div>
                <div className="text-xs text-muted-foreground">{p.slug ?? "—"}</div>
              </div>
              <Switch
                checked={p.active}
                onCheckedChange={() => togglePlaylist(p)}
                onClick={(e) => e.stopPropagation()}
              />
            </button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4">
          {!selected ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              {t("ads_select_playlist")}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div className="font-semibold">{fmt(t("ui_items_n"), { n: items.length })}</div>
                <Select onValueChange={addItem}>
                  <SelectTrigger className="w-60">
                    <SelectValue placeholder={t("ads_add_ad")} />
                  </SelectTrigger>
                  <SelectContent>
                    {availableAds.map((a) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {items.map((it, idx) => {
                const ad = availableAds.find((a) => a.id === it.ad_id);
                return (
                  <div key={it.id} className="flex items-center gap-2 rounded-md border p-2">
                    <span className="w-6 text-xs text-muted-foreground">#{idx + 1}</span>
                    <span className="flex-1 truncate text-sm">
                      {ad?.title ?? it.ad_id.slice(0, 8)}
                    </span>
                    <span className="text-xs text-muted-foreground">{it.duration_seconds}s</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => move(idx, -1)}
                      disabled={idx === 0}
                    >
                      ↑
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => move(idx, 1)}
                      disabled={idx === items.length - 1}
                    >
                      ↓
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => removeItem(it.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                );
              })}
              {items.length === 0 && (
                <div className="text-center text-xs text-muted-foreground">
                  {t("ads_empty_playlist")}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ============ Stats Tab ============
function StatsTab() {
  const { t } = useI18n();
  const [stats, setStats] = useState({
    impressions: 0,
    clicks: 0,
    ctr: 0,
    activeAds: 0,
    activeSponsored: 0,
    pendingSponsored: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const [{ count: imp }, { count: clk }, { count: aa }, { count: as }, { count: ps }] =
        await Promise.all([
          supabase.from("ad_impressions").select("*", { count: "exact", head: true }),
          supabase.from("ad_clicks").select("*", { count: "exact", head: true }),
          supabase
            .from("platform_ads")
            .select("*", { count: "exact", head: true })
            .eq("active", true),
          supabase
            .from("sponsored_posts")
            .select("*", { count: "exact", head: true })
            .eq("status", "active"),
          supabase
            .from("sponsored_posts")
            .select("*", { count: "exact", head: true })
            .in("status", ["pending_review", "pending_payment"]),
        ]);
      setStats({
        impressions: imp ?? 0,
        clicks: clk ?? 0,
        ctr: imp ? Math.round(((clk ?? 0) / imp) * 10000) / 100 : 0,
        activeAds: aa ?? 0,
        activeSponsored: as ?? 0,
        pendingSponsored: ps ?? 0,
      });
      setLoading(false);
    })();
  }, []);

  if (loading) return <Loader2 className="mx-auto h-8 w-8 animate-spin" />;

  const tiles = [
    { label: t("ads_total_views"), value: stats.impressions.toLocaleString() },
    { label: t("ads_clicks_label"), value: stats.clicks.toLocaleString() },
    { label: "CTR", value: `${stats.ctr}%` },
    { label: t("ads_active_ads"), value: stats.activeAds },
    { label: t("ads_active_sponsored"), value: stats.activeSponsored },
    { label: t("status_pending"), value: stats.pendingSponsored },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {tiles.map((tile) => (
        <Card key={tile.label}>
          <CardContent className="p-4">
            <div className="text-xs text-muted-foreground">{tile.label}</div>
            <div className="mt-1 text-2xl font-bold">{tile.value}</div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

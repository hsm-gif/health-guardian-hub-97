import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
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
import type { Playlist, PlaylistItem } from "./types";

export function PlaylistsTab() {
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
                <Button size="sm" aria-label={t("common_add")}>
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
                      aria-label={t("common_name")}
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>{t("ads_playlist_slug")}</Label>
                    <Input
                      aria-label={t("ads_playlist_slug")}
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
                      <SelectTrigger aria-label={t("ads_transition")}>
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
                aria-label={t("active")}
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
                  <SelectTrigger aria-label={t("ads_add_ad")} className="w-60">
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
                    <Button
                      aria-label={t("delete")}
                      size="sm"
                      variant="ghost"
                      onClick={() => removeItem(it.id)}
                    >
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

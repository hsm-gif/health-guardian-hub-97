import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Send, X, Image as ImageIcon, Camera } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { updateGroup } from "@/lib/social-groups.functions";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { GroupImageUploader } from "@/components/social/GroupImageUploader";
import { useI18n } from "@/lib/i18n";

export type Group = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  privacy: "public" | "private" | "secret";
  members_count: number;
  created_by: string;
  post_approval: boolean;
};

export function GroupNotFound() {
  const { t } = useI18n();
  return (
    <div className="py-20 text-center text-sm text-muted-foreground">{t("grp_not_found")}</div>
  );
}

export function GroupComposer({
  onSubmit,
  postApproval,
}: {
  onSubmit: (text: string, imageUrl: string | null) => Promise<void> | void;
  postApproval: boolean;
}) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  const pickImage = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("grp_image_too_big"));
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `group-posts/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from("social-media")
        .upload(path, file, { cacheControl: "3600", upsert: false });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from("social-media").getPublicUrl(path);
      setImageUrl(data.publicUrl);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      await onSubmit(text.trim(), imageUrl);
      setText("");
      setImageUrl(null);
      if (postApproval) toast.info(t("grp_post_pending"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-2 p-3">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          maxLength={1000}
          placeholder={t("grp_write_placeholder")}
        />
        {imageUrl && (
          <div className="relative">
            <img src={imageUrl} alt="" className="max-h-60 w-full rounded-lg border object-cover" />
            <Button
              aria-label={t("a11y_remove")}
              size="icon"
              variant="secondary"
              className="absolute right-2 top-2 h-7 w-7"
              onClick={() => setImageUrl(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        {postApproval && (
          <p className="text-xs text-muted-foreground">{t("grp_posts_need_approval")}</p>
        )}
        <div className="flex items-center justify-between">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ImageIcon className="h-4 w-4" />
            {uploading ? t("grp_sending") : t("grp_image")}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) pickImage(f);
                e.target.value = "";
              }}
            />
          </label>
          <Button size="sm" onClick={submit} disabled={busy || uploading || !text.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {t("grp_publish")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function GroupSettingsForm({
  group,
  onSaved,
  updateFn,
}: {
  group: Group;
  onSaved: () => void;
  updateFn: ReturnType<typeof useServerFn<typeof updateGroup>>;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(group.name);
  const [description, setDescription] = useState(group.description ?? "");
  const [privacy, setPrivacy] = useState(group.privacy);
  const [postApproval, setPostApproval] = useState(group.post_approval);
  const mut = useMutation({
    mutationFn: () =>
      updateFn({
        data: {
          group_id: group.id,
          name,
          description: description || null,
          privacy,
          post_approval: postApproval,
        },
      }),
    onSuccess: () => {
      toast.success(t("grp_updated"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="space-y-2">
          <Label>{t("grp_cover")}</Label>
          <div className="flex items-center gap-3">
            {group.cover_url ? (
              <img src={group.cover_url} alt="" className="h-16 w-32 rounded border object-cover" />
            ) : (
              <div className="flex h-16 w-32 items-center justify-center rounded border bg-muted">
                <Camera className="h-6 w-6 text-muted-foreground" />
              </div>
            )}
            <GroupImageUploader
              groupId={group.id}
              kind="cover"
              onUploaded={async (url) => {
                await updateFn({ data: { group_id: group.id, cover_url: url } });
                onSaved();
              }}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>{t("grp_avatar")}</Label>
          <div className="flex items-center gap-3">
            <Avatar className="h-16 w-16">
              {group.avatar_url && <AvatarImage src={group.avatar_url} />}
              <AvatarFallback>{group.name.slice(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <GroupImageUploader
              groupId={group.id}
              kind="avatar"
              onUploaded={async (url) => {
                await updateFn({ data: { group_id: group.id, avatar_url: url } });
                onSaved();
              }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="s-name">{t("common_name")}</Label>
          <Input
            id="s-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-desc">{t("description")}</Label>
          <Textarea
            id="s-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={500}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t("grp_privacy")}</Label>
          <Select value={privacy} onValueChange={(v) => setPrivacy(v as Group["privacy"])}>
            <SelectTrigger aria-label={t("grp_privacy")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="public">{t("grp_privacy_public")}</SelectItem>
              <SelectItem value="private">{t("grp_privacy_private")}</SelectItem>
              <SelectItem value="secret">{t("grp_privacy_secret")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between rounded-lg border p-3">
          <div className="space-y-0.5">
            <Label>{t("grp_approval")}</Label>
            <p className="text-xs text-muted-foreground">{t("grp_approval_desc")}</p>
          </div>
          <Switch
            aria-label={t("grp_approval")}
            checked={postApproval}
            onCheckedChange={setPostApproval}
          />
        </div>
        <div className="flex justify-end">
          <Button onClick={() => mut.mutate()} disabled={mut.isPending || name.trim().length < 3}>
            {mut.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {t("save")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

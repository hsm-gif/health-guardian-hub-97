import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { createShortVideo } from "@/lib/reels.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { useI18n, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/reels/upload")({
  component: UploadReel,
});

const MAX_SIZE = 100 * 1024 * 1024;
const MAX_DURATION = 180;

function UploadReel() {
  const { t } = useI18n();
  const { user } = useAuth();
  const nav = useNavigate();
  const create = useMutation({ mutationFn: useServerFn(createShortVideo) });
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(0);
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState<"social" | "medical">("social");
  const [uploading, setUploading] = useState(false);

  const onPick = (f: File | null) => {
    if (!f) return;
    if (f.size > MAX_SIZE) {
      toast.error(t("reel_too_big"));
      return;
    }
    if (!["video/mp4", "video/webm", "video/quicktime"].includes(f.type)) {
      toast.error(t("reel_bad_format"));
      return;
    }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const onSubmit = async () => {
    if (!file || !user) return;
    if (duration <= 0 || duration > MAX_DURATION) {
      toast.error(t("reel_bad_duration"));
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "mp4";
      const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("reels")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const res = await create.mutateAsync({
        data: {
          storage_path: path,
          duration_seconds: Math.round(duration),
          caption: caption.trim() || undefined,
          category,
          visibility: "public",
        },
      });
      toast.success(t("reel_published"));
      nav({ to: "/reels", search: { v: res.id } as never });
    } catch (e) {
      toast.error(errorText(e, t, "reel_upload_error"));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="container mx-auto max-w-lg space-y-4 py-6">
      <h1 className="text-2xl font-semibold">{t("reel_publish_title")}</h1>
      <Card className="space-y-4 p-4">
        <div>
          <Label>{t("reel_file_hint")}</Label>
          <Input
            ref={fileRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            onChange={(e) => onPick(e.target.files?.[0] ?? null)}
          />
        </div>
        {preview && (
          <video
            src={preview}
            controls
            playsInline
            className="max-h-80 w-full rounded-md bg-black"
            onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          />
        )}
        <div>
          <Label>{t("reel_caption")}</Label>
          <Textarea
            aria-label={t("reel_caption")}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={500}
            placeholder={t("reel_caption_placeholder")}
          />
        </div>
        <div>
          <Label>{t("category")}</Label>
          <Select value={category} onValueChange={(v) => setCategory(v as "social" | "medical")}>
            <SelectTrigger aria-label={t("category")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="social">{t("cat_social")}</SelectItem>
              <SelectItem value="medical">{t("cat_medical")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => nav({ to: "/reels" })}>
            {t("cancel")}
          </Button>
          <Button onClick={onSubmit} disabled={!file || uploading}>
            {uploading ? t("reel_sending") : t("grp_publish")}
          </Button>
        </div>
      </Card>
    </div>
  );
}

import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";

export function GroupImageUploader({
  groupId,
  kind,
  onUploaded,
  className,
  label,
}: {
  groupId: string;
  kind: "avatar" | "cover";
  onUploaded: (url: string) => void | Promise<void>;
  className?: string;
  label?: string;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handle = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error(t("img_select"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t("grp_image_too_big"));
      return;
    }
    setBusy(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${groupId}/${kind}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("social-groups")
        .upload(path, file, { cacheControl: "3600", upsert: false });
      if (error) throw new Error(error.message);
      const { data } = supabase.storage.from("social-groups").getPublicUrl(path);
      await onUploaded(data.publicUrl);
      toast.success(t("img_updated"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handle(f);
          e.target.value = "";
        }}
      />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className={cn("gap-2", className)}
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
        {label ?? (kind === "avatar" ? t("img_change_photo") : t("img_change_cover"))}
      </Button>
    </>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { createLiveStream } from "@/lib/live.functions";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n, errorText } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/live/new")({
  component: NewLive,
});

function NewLive() {
  const { t } = useI18n();
  const nav = useNavigate();
  const create = useMutation({ mutationFn: useServerFn(createLiveStream) });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<"social" | "medical">("social");

  const onStart = async () => {
    if (!title.trim()) {
      toast.error(t("live_title_required"));
      return;
    }
    try {
      const res = await create.mutateAsync({
        data: { title: title.trim(), description: description.trim() || undefined, category },
      });
      toast.success(t("live_created"));
      nav({ to: "/live/$id", params: { id: res.id } });
    } catch (e) {
      toast.error(errorText(e, t, "live_create_failed"));
    }
  };

  return (
    <div className="container mx-auto max-w-lg space-y-4 py-6">
      <h1 className="text-2xl font-semibold">{t("live_new")}</h1>
      <Card className="space-y-4 p-4">
        <div>
          <Label>{t("admin_help_title_field")}</Label>
          <Input
            aria-label={t("admin_help_title_field")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
        </div>
        <div>
          <Label>{t("description")}</Label>
          <Textarea
            aria-label={t("description")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={2000}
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
              <SelectItem value="medical">{t("live_medical_pro")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={onStart} disabled={create.isPending}>
          {create.isPending ? t("live_creating") : t("live_start")}
        </Button>
      </Card>
    </div>
  );
}

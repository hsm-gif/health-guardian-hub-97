import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/lib/auth";
import { adminListAiSettings, adminUpsertAiSetting } from "@/lib/subscriptions.functions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/ai-settings")({
  component: AiSettingsPage,
});

type Setting = {
  id?: string;
  provider: string;
  model_code: string;
  kind: "text" | "image" | "video";
  display_name: string | null;
  input_cost_per_1k_cents: number;
  output_cost_per_1k_cents: number;
  image_cost_cents: number;
  video_cost_per_sec_cents: number;
  default_for_plan: string | null;
  active: boolean;
  sort_order: number;
};

function AiSettingsPage() {
  const { t } = useI18n();
  const { isPlatformAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [loading, isPlatformAdmin, navigate]);

  const qc = useQueryClient();
  const listFn = useServerFn(adminListAiSettings);
  const upsertFn = useServerFn(adminUpsertAiSetting);
  const settingsQ = useQuery({ queryKey: ["ai-settings"], queryFn: () => listFn() });
  const [editing, setEditing] = useState<Setting | null>(null);

  const upsert = useMutation({
    mutationFn: (s: Setting) => upsertFn({ data: s }),
    onSuccess: () => {
      toast.success(t("ai_model_saved"));
      qc.invalidateQueries({ queryKey: ["ai-settings"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("adm_tile_ai")}</h1>
          <p className="text-sm text-muted-foreground">{t("ai_settings_desc")}</p>
        </div>
        <Button
          onClick={() =>
            setEditing({
              provider: "lovable",
              model_code: "",
              kind: "text",
              display_name: "",
              input_cost_per_1k_cents: 0,
              output_cost_per_1k_cents: 0,
              image_cost_cents: 0,
              video_cost_per_sec_cents: 0,
              default_for_plan: null,
              active: true,
              sort_order: 50,
            })
          }
        >
          {t("ai_new_model")}
        </Button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {(settingsQ.data?.settings ?? []).map((s) => (
          <Card key={s.model_code}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-base">
                {s.display_name || s.model_code}
                <Badge variant={s.active ? "default" : "secondary"}>{s.kind}</Badge>
              </CardTitle>
              <p className="text-xs text-muted-foreground font-mono">{s.model_code}</p>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <div>
                {t("ai_provider_line")} {s.provider}
              </div>
              {s.kind === "text" && (
                <div>
                  {t("ai_cost_line")} {s.input_cost_per_1k_cents}¢ in / {s.output_cost_per_1k_cents}
                  ¢ out / 1k
                </div>
              )}
              {s.kind === "image" && (
                <div>
                  {t("ai_cost_line")} {s.image_cost_cents}¢ / image
                </div>
              )}
              {s.kind === "video" && (
                <div>
                  {t("ai_cost_line")} {s.video_cost_per_sec_cents}¢ / s
                </div>
              )}
              {s.default_for_plan && (
                <div>
                  {t("ai_default_for")} <Badge>{s.default_for_plan}</Badge>
                </div>
              )}
              <Button
                size="sm"
                variant="outline"
                className="mt-2"
                onClick={() => setEditing(s as Setting)}
              >
                {t("sl_edit")}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <SettingDialog
        setting={editing}
        onClose={() => setEditing(null)}
        onSave={(s) => upsert.mutate(s)}
      />
    </div>
  );
}

function SettingDialog({
  setting,
  onClose,
  onSave,
}: {
  setting: Setting | null;
  onClose: () => void;
  onSave: (s: Setting) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<Setting | null>(setting);
  useEffect(() => setForm(setting), [setting]);
  if (!form) return null;
  const upd = (p: Partial<Setting>) => setForm({ ...form, ...p });

  return (
    <Dialog open={!!setting} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("ai_model")}</DialogTitle>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("ai_provider")}</Label>
            <Input
              aria-label={t("ai_provider")}
              value={form.provider}
              onChange={(e) => upd({ provider: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("ai_model_code")}</Label>
            <Input
              aria-label={t("ai_model_code")}
              value={form.model_code}
              onChange={(e) => upd({ model_code: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("ai_display_name")}</Label>
            <Input
              aria-label={t("ai_display_name")}
              value={form.display_name ?? ""}
              onChange={(e) => upd({ display_name: e.target.value })}
            />
          </div>
          <div>
            <Label>{t("type")}</Label>
            <Select
              value={form.kind}
              onValueChange={(v) => upd({ kind: v as "text" | "image" | "video" })}
            >
              <SelectTrigger aria-label={t("type")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="text">{t("ai_text")}</SelectItem>
                <SelectItem value="image">{t("grp_image")}</SelectItem>
                <SelectItem value="video">{t("reel_default_title")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("ai_cost_in")}</Label>
            <Input
              aria-label={t("ai_cost_in")}
              type="number"
              step="0.01"
              value={form.input_cost_per_1k_cents}
              onChange={(e) => upd({ input_cost_per_1k_cents: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>{t("ai_cost_out")}</Label>
            <Input
              aria-label={t("ai_cost_out")}
              type="number"
              step="0.01"
              value={form.output_cost_per_1k_cents}
              onChange={(e) => upd({ output_cost_per_1k_cents: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>{t("ai_cost_image")}</Label>
            <Input
              aria-label={t("ai_cost_image")}
              type="number"
              value={form.image_cost_cents}
              onChange={(e) => upd({ image_cost_cents: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>{t("ai_cost_video")}</Label>
            <Input
              aria-label={t("ai_cost_video")}
              type="number"
              value={form.video_cost_per_sec_cents}
              onChange={(e) => upd({ video_cost_per_sec_cents: Number(e.target.value) })}
            />
          </div>
          <div>
            <Label>{t("ai_default_plan")}</Label>
            <Select
              value={form.default_for_plan ?? "none"}
              onValueChange={(v) => upd({ default_for_plan: v === "none" ? null : v })}
            >
              <SelectTrigger aria-label={t("ai_default_plan")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("ai_none")}</SelectItem>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="pro">Pro</SelectItem>
                <SelectItem value="max">Max</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Switch
              aria-label={t("active")}
              checked={form.active}
              onCheckedChange={(c) => upd({ active: c })}
            />
            <Label>{t("active")}</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button onClick={() => onSave(form)}>{t("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

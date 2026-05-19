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
import {
  adminListAiSettings,
  adminUpsertAiSetting,
} from "@/lib/subscriptions.functions";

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
      toast.success("Modèle enregistré");
      qc.invalidateQueries({ queryKey: ["ai-settings"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Modèles IA</h1>
          <p className="text-sm text-muted-foreground">
            Configurez les modèles disponibles par plan et leurs coûts estimés.
          </p>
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
          + Nouveau modèle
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
              <div>Fournisseur : {s.provider}</div>
              {s.kind === "text" && (
                <div>Coût : {s.input_cost_per_1k_cents}¢ in / {s.output_cost_per_1k_cents}¢ out / 1k</div>
              )}
              {s.kind === "image" && <div>Coût : {s.image_cost_cents}¢ / image</div>}
              {s.kind === "video" && <div>Coût : {s.video_cost_per_sec_cents}¢ / s</div>}
              {s.default_for_plan && <div>Défaut pour : <Badge>{s.default_for_plan}</Badge></div>}
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setEditing(s as Setting)}>
                Éditer
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <SettingDialog setting={editing} onClose={() => setEditing(null)} onSave={(s) => upsert.mutate(s)} />
    </div>
  );
}

function SettingDialog({ setting, onClose, onSave }: { setting: Setting | null; onClose: () => void; onSave: (s: Setting) => void }) {
  const [form, setForm] = useState<Setting | null>(setting);
  useEffect(() => setForm(setting), [setting]);
  if (!form) return null;
  const upd = (p: Partial<Setting>) => setForm({ ...form, ...p });

  return (
    <Dialog open={!!setting} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Modèle IA</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <div><Label>Fournisseur</Label><Input value={form.provider} onChange={(e) => upd({ provider: e.target.value })} /></div>
          <div><Label>Code modèle</Label><Input value={form.model_code} onChange={(e) => upd({ model_code: e.target.value })} /></div>
          <div><Label>Nom affiché</Label><Input value={form.display_name ?? ""} onChange={(e) => upd({ display_name: e.target.value })} /></div>
          <div><Label>Type</Label>
            <Select value={form.kind} onValueChange={(v) => upd({ kind: v as "text" | "image" | "video" })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Texte</SelectItem>
                <SelectItem value="image">Image</SelectItem>
                <SelectItem value="video">Vidéo</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div><Label>Coût input / 1k ¢</Label><Input type="number" step="0.01" value={form.input_cost_per_1k_cents} onChange={(e) => upd({ input_cost_per_1k_cents: Number(e.target.value) })} /></div>
          <div><Label>Coût output / 1k ¢</Label><Input type="number" step="0.01" value={form.output_cost_per_1k_cents} onChange={(e) => upd({ output_cost_per_1k_cents: Number(e.target.value) })} /></div>
          <div><Label>Coût image ¢</Label><Input type="number" value={form.image_cost_cents} onChange={(e) => upd({ image_cost_cents: Number(e.target.value) })} /></div>
          <div><Label>Coût vidéo /s ¢</Label><Input type="number" value={form.video_cost_per_sec_cents} onChange={(e) => upd({ video_cost_per_sec_cents: Number(e.target.value) })} /></div>
          <div><Label>Défaut pour plan</Label>
            <Select value={form.default_for_plan ?? "none"} onValueChange={(v) => upd({ default_for_plan: v === "none" ? null : v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Aucun</SelectItem>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="pro">Pro</SelectItem>
                <SelectItem value="max">Max</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 pt-6">
            <Switch checked={form.active} onCheckedChange={(c) => upd({ active: c })} />
            <Label>Actif</Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={() => onSave(form)}>Enregistrer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

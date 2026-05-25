import { useState } from "react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { upsertAlertRule } from "@/lib/epidemiology.functions";

export function AlertRuleDialog({
  trigger,
  diseases,
  initial,
}: {
  trigger: React.ReactNode;
  diseases: { id: string; name_fr: string; icd10_code: string }[];
  initial?: any;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    id: initial?.id,
    disease_id: initial?.disease_id ?? "",
    window_days: initial?.window_days ?? 7,
    min_cases: initial?.min_cases ?? 10,
    pct_spike: initial?.pct_spike ?? 30,
    scope: initial?.scope ?? "national",
    notify_authority: initial?.notify_authority ?? false,
    active: initial?.active ?? true,
  });
  const upsert = useServerFn(upsertAlertRule);
  const qc = useQueryClient();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.disease_id) return toast.error("Sélectionnez une maladie.");
    try {
      await upsert({
        data: {
          ...form,
          window_days: Number(form.window_days),
          min_cases: Number(form.min_cases),
          pct_spike: Number(form.pct_spike),
        },
      });
      toast.success("Règle enregistrée");
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["epi", "rules"] });
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Configurer un seuil d'alerte</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label>Maladie</Label>
            <Select
              value={form.disease_id}
              onValueChange={(v) => setForm({ ...form, disease_id: v })}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choisir une maladie" />
              </SelectTrigger>
              <SelectContent>
                {diseases.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.icd10_code} — {d.name_fr}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label>Fenêtre (jours)</Label>
              <Input
                type="number"
                min={1}
                value={form.window_days}
                onChange={(e) => setForm({ ...form, window_days: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Cas minimum</Label>
              <Input
                type="number"
                min={1}
                value={form.min_cases}
                onChange={(e) => setForm({ ...form, min_cases: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Hausse %</Label>
              <Input
                type="number"
                min={0}
                value={form.pct_spike}
                onChange={(e) => setForm({ ...form, pct_spike: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <Label>Portée</Label>
            <Select value={form.scope} onValueChange={(v) => setForm({ ...form, scope: v })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="clinic">Clinique</SelectItem>
                <SelectItem value="region">Région</SelectItem>
                <SelectItem value="national">National</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div>
              <p className="text-sm font-medium">Notifier l'autorité sanitaire</p>
              <p className="text-xs text-muted-foreground">
                Génère automatiquement un rapport prêt à envoyer.
              </p>
            </div>
            <Switch
              checked={form.notify_authority}
              onCheckedChange={(v) => setForm({ ...form, notify_authority: v })}
            />
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <p className="text-sm font-medium">Règle active</p>
            <Switch
              checked={form.active}
              onCheckedChange={(v) => setForm({ ...form, active: v })}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit">Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CheckCircle2, Clock, Phone, Plus, Stethoscope, Loader2 } from "lucide-react";

type Member = {
  user_id: string;
  role: string;
  profile?: { full_name: string | null } | null;
};

type Task = {
  id: string;
  clinic_id: string;
  assigned_to: string | null;
  patient_id: string | null;
  title: string;
  description: string | null;
  type: string;
  priority: string;
  due_at: string | null;
  status: "pending" | "in_progress" | "done" | "cancelled";
  recurrence: string;
  created_at: string;
};

const TYPE_LABEL: Record<string, { fr: string; icon: typeof Phone }> = {
  phone_call: { fr: "Appel téléphonique", icon: Phone },
  follow_up: { fr: "Suivi", icon: Clock },
  reminder: { fr: "Rappel", icon: Clock },
  lab_result: { fr: "Résultat labo", icon: CheckCircle2 },
  surgery_prep: { fr: "Préparation bloc", icon: Stethoscope },
  other: { fr: "Autre", icon: Clock },
};

const PRIORITY_COLOR: Record<string, string> = {
  low: "bg-muted text-muted-foreground",
  normal: "bg-blue-500/15 text-blue-700 dark:text-blue-300",
  high: "bg-orange-500/15 text-orange-700 dark:text-orange-300",
  urgent: "bg-red-500/15 text-red-700 dark:text-red-300",
};

export function TasksManager({ clinicId, members }: { clinicId: string; members: Member[] }) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    description: "",
    type: "phone_call",
    priority: "normal",
    assigned_to: "",
    due_at: "",
    recurrence: "none",
  });

  useEffect(() => {
    load();
  }, [clinicId]);

  async function load() {
    setLoading(true);
    const { data } = await (supabase as any)
      .from("clinic_tasks")
      .select("*")
      .eq("clinic_id", clinicId)
      .order("due_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false });
    setTasks((data as Task[]) ?? []);
    setLoading(false);
  }

  async function createTask() {
    if (!user || !form.title.trim()) return;
    const payload = {
      clinic_id: clinicId,
      created_by: user.id,
      assigned_to: form.assigned_to || null,
      title: form.title.trim(),
      description: form.description.trim() || null,
      type: form.type,
      priority: form.priority,
      due_at: form.due_at ? new Date(form.due_at).toISOString() : null,
      recurrence: form.recurrence,
    };
    const { error, data } = await (supabase as any)
      .from("clinic_tasks")
      .insert(payload)
      .select()
      .single();
    if (error) return toast.error(error.message);
    // Notify assignee
    if (form.assigned_to && form.assigned_to !== user.id) {
      await (supabase as any).from("notifications").insert({
        user_id: form.assigned_to,
        kind: "task",
        title: `Nouvelle tâche : ${form.title}`,
        body: form.description || null,
        link: "/clinic/manage?tab=tasks",
      });
    }
    toast.success("Tâche créée");
    setOpen(false);
    setForm({ title: "", description: "", type: "phone_call", priority: "normal", assigned_to: "", due_at: "", recurrence: "none" });
    load();
  }

  async function updateStatus(id: string, status: Task["status"]) {
    const { error } = await (supabase as any)
      .from("clinic_tasks")
      .update({
        status,
        completed_at: status === "done" ? new Date().toISOString() : null,
      })
      .eq("id", id);
    if (error) return toast.error(error.message);
    load();
  }

  const columns: Array<{ key: Task["status"]; label: string }> = [
    { key: "pending", label: "À faire" },
    { key: "in_progress", label: "En cours" },
    { key: "done", label: "Terminé" },
  ];

  const memberName = (uid: string | null) =>
    members.find((m) => m.user_id === uid)?.profile?.full_name || "Non assigné";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold">Tâches d'équipe</h3>
          <p className="text-xs text-muted-foreground">
            Répartissez le travail entre secrétaire, infirmier, médecin.
          </p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4" /> Nouvelle tâche</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Créer une tâche</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>Titre</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Appeler M. X pour suivi..." />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Type</Label>
                  <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Object.entries(TYPE_LABEL).map(([k, v]) => (
                        <SelectItem key={k} value={k}>{v.fr}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Priorité</Label>
                  <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Basse</SelectItem>
                      <SelectItem value="normal">Normale</SelectItem>
                      <SelectItem value="high">Haute</SelectItem>
                      <SelectItem value="urgent">Urgente</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Assigner à</Label>
                <Select value={form.assigned_to || "_none"} onValueChange={(v) => setForm({ ...form, assigned_to: v === "_none" ? "" : v })}>
                  <SelectTrigger><SelectValue placeholder="Non assigné" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">Non assigné</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.profile?.full_name || "—"} <span className="text-xs text-muted-foreground">({m.role})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Échéance</Label>
                  <Input type="datetime-local" value={form.due_at} onChange={(e) => setForm({ ...form, due_at: e.target.value })} />
                </div>
                <div>
                  <Label>Récurrence</Label>
                  <Select value={form.recurrence} onValueChange={(v) => setForm({ ...form, recurrence: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucune</SelectItem>
                      <SelectItem value="daily">Quotidienne</SelectItem>
                      <SelectItem value="weekly">Hebdomadaire</SelectItem>
                      <SelectItem value="monthly">Mensuelle</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={createTask} className="w-full">Créer</Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin" /></div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {columns.map((col) => {
            const colTasks = tasks.filter((t) => t.status === col.key);
            return (
              <div key={col.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-sm font-medium">{col.label}</span>
                  <Badge variant="outline">{colTasks.length}</Badge>
                </div>
                <div className="space-y-2 min-h-[80px]">
                  {colTasks.length === 0 && (
                    <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">Aucune</div>
                  )}
                  {colTasks.map((t) => {
                    const Icon = TYPE_LABEL[t.type]?.icon || Clock;
                    return (
                      <Card key={t.id} className="overflow-hidden">
                        <CardContent className="space-y-2 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Icon className="h-3.5 w-3.5 text-primary" />
                              <span className="text-sm font-medium">{t.title}</span>
                            </div>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${PRIORITY_COLOR[t.priority]}`}>{t.priority}</span>
                          </div>
                          {t.description && <p className="text-xs text-muted-foreground line-clamp-2">{t.description}</p>}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span>👤 {memberName(t.assigned_to)}</span>
                            {t.due_at && <span>📅 {new Date(t.due_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</span>}
                            {t.recurrence !== "none" && <Badge variant="outline" className="text-[10px]">{t.recurrence}</Badge>}
                          </div>
                          <div className="flex gap-1 pt-1">
                            {col.key !== "pending" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => updateStatus(t.id, "pending")}>← À faire</Button>}
                            {col.key !== "in_progress" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => updateStatus(t.id, "in_progress")}>En cours</Button>}
                            {col.key !== "done" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => updateStatus(t.id, "done")}>✓ Terminé</Button>}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

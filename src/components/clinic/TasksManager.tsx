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
  Dialog,
  DialogContent,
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
import { CheckCircle2, Clock, Phone, Plus, Stethoscope, Loader2 } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { codeLabel } from "@/lib/status-labels";
import { formatDateTime } from "@/lib/format";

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
  phone_call: { fr: "task_type_phone_call", icon: Phone },
  follow_up: { fr: "task_type_follow_up", icon: Clock },
  reminder: { fr: "task_type_reminder", icon: Clock },
  lab_result: { fr: "task_type_lab_result", icon: CheckCircle2 },
  surgery_prep: { fr: "task_type_surgery_prep", icon: Stethoscope },
  other: { fr: "task_type_other", icon: Clock },
};

const PRIORITY_COLOR: Record<string, string> = {
  low: "bg-muted text-muted-foreground",
  normal: "bg-info/15 text-info ",
  high: "bg-warning/15 text-warning-ink ",
  urgent: "bg-destructive/15 text-destructive ",
};

export function TasksManager({ clinicId, members }: { clinicId: string; members: Member[] }) {
  const { t, lang } = useI18n();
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
    const { data } = await supabase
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
    const { error, data } = await supabase.from("clinic_tasks").insert(payload).select().single();
    if (error) return toast.error(error.message);
    // The assignee is notified by the trg_clinic_tasks_notify_assignee DB trigger.
    toast.success(t("task_created"));
    setOpen(false);
    setForm({
      title: "",
      description: "",
      type: "phone_call",
      priority: "normal",
      assigned_to: "",
      due_at: "",
      recurrence: "none",
    });
    load();
  }

  async function updateStatus(id: string, status: Task["status"]) {
    const { error } = await supabase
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
    { key: "pending", label: t("task_todo") },
    { key: "in_progress", label: t("st_in_progress") },
    { key: "done", label: t("st_done") },
  ];

  const memberName = (uid: string | null) =>
    members.find((m) => m.user_id === uid)?.profile?.full_name || t("task_unassigned");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold">{t("task_title")}</h3>
          <p className="text-xs text-muted-foreground">{t("task_subtitle")}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4" /> {t("task_new")}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t("task_create")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div>
                <Label>{t("admin_help_title_field")}</Label>
                <Input
                  aria-label={t("admin_help_title_field")}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={t("task_title_placeholder")}
                />
              </div>
              <div>
                <Label>{t("description")}</Label>
                <Textarea
                  aria-label={t("description")}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>{t("type")}</Label>
                  <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v })}>
                    <SelectTrigger aria-label={t("type")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(TYPE_LABEL).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {t(v.fr)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>{t("task_priority")}</Label>
                  <Select
                    value={form.priority}
                    onValueChange={(v) => setForm({ ...form, priority: v })}
                  >
                    <SelectTrigger aria-label={t("task_priority")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">{t("task_prio_low")}</SelectItem>
                      <SelectItem value="normal">{t("task_prio_normal")}</SelectItem>
                      <SelectItem value="high">{t("task_prio_high")}</SelectItem>
                      <SelectItem value="urgent">{t("task_prio_urgent")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>{t("task_assign_to")}</Label>
                <Select
                  value={form.assigned_to || "_none"}
                  onValueChange={(v) => setForm({ ...form, assigned_to: v === "_none" ? "" : v })}
                >
                  <SelectTrigger aria-label={t("task_assign_to")}>
                    <SelectValue placeholder={t("task_unassigned")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_none">{t("task_unassigned")}</SelectItem>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.profile?.full_name || "—"}{" "}
                        <span className="text-xs text-muted-foreground">({m.role})</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>{t("task_due")}</Label>
                  <Input
                    aria-label={t("task_due")}
                    type="datetime-local"
                    value={form.due_at}
                    onChange={(e) => setForm({ ...form, due_at: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("task_recurrence")}</Label>
                  <Select
                    value={form.recurrence}
                    onValueChange={(v) => setForm({ ...form, recurrence: v })}
                  >
                    <SelectTrigger aria-label={t("task_recurrence")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("common_none_f")}</SelectItem>
                      <SelectItem value="daily">{t("task_rec_daily")}</SelectItem>
                      <SelectItem value="weekly">{t("task_rec_weekly")}</SelectItem>
                      <SelectItem value="monthly">{t("task_rec_monthly")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button onClick={createTask} className="w-full">
                {t("rfq_create")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {loading ? (
        <div className="flex justify-center py-10">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {columns.map((col) => {
            const colTasks = tasks.filter((task) => task.status === col.key);
            return (
              <div key={col.key} className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <span className="text-sm font-medium">{col.label}</span>
                  <Badge variant="outline">{colTasks.length}</Badge>
                </div>
                <div className="space-y-2 min-h-[80px]">
                  {colTasks.length === 0 && (
                    <div className="rounded-lg border border-dashed p-4 text-center text-xs text-muted-foreground">
                      {t("common_none_f")}
                    </div>
                  )}
                  {colTasks.map((task) => {
                    const Icon = TYPE_LABEL[task.type]?.icon || Clock;
                    return (
                      <Card key={task.id} className="overflow-hidden">
                        <CardContent className="space-y-2 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Icon className="h-3.5 w-3.5 text-primary" />
                              <span className="text-sm font-medium">{task.title}</span>
                            </div>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${PRIORITY_COLOR[task.priority]}`}
                            >
                              {codeLabel(t, "task_prio_", task.priority)}
                            </span>
                          </div>
                          {task.description && (
                            <p className="text-xs text-muted-foreground line-clamp-2">
                              {task.description}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                            <span>👤 {memberName(task.assigned_to)}</span>
                            {task.due_at && <span>📅 {formatDateTime(task.due_at, lang)}</span>}
                            {task.recurrence !== "none" && (
                              <Badge variant="outline" className="text-[10px]">
                                {codeLabel(t, "task_rec_", task.recurrence)}
                              </Badge>
                            )}
                          </div>
                          <div className="flex gap-1 pt-1">
                            {col.key !== "pending" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => updateStatus(task.id, "pending")}
                              >
                                {t("task_move_todo")}
                              </Button>
                            )}
                            {col.key !== "in_progress" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => updateStatus(task.id, "in_progress")}
                              >
                                {t("st_in_progress")}
                              </Button>
                            )}
                            {col.key !== "done" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() => updateStatus(task.id, "done")}
                              >
                                {t("task_move_done")}
                              </Button>
                            )}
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

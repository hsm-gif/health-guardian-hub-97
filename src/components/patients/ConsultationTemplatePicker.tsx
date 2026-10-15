import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import {
  builtinTemplatesFor,
  type TemplateFields,
  type TemplateLang,
} from "@/lib/consultation-templates";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// É5 / 3.8 — Consultation templates in the new-visit form: built-in note
// skeletons (the doctor's specialty first) and the doctor's own templates.
export function ConsultationTemplatePicker({
  current,
  onApply,
}: {
  current: TemplateFields;
  onApply: (fields: TemplateFields) => void;
}) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const qc = useQueryClient();
  const l = (["fr", "ar", "en"].includes(lang) ? lang : "fr") as TemplateLang;

  const { data: profile } = useQuery({
    queryKey: ["my-specialty", user?.id],
    enabled: !!user,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("specialty, specialties")
        .eq("id", user!.id)
        .maybeSingle();
      return data;
    },
  });
  const { data: mine = [] } = useQuery({
    queryKey: ["consultation-templates", user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consultation_templates")
        .select("id, name, symptoms, notes")
        .order("name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const builtins = builtinTemplatesFor([profile?.specialty, ...(profile?.specialties ?? [])]);

  const choose = (value: string) => {
    const own = mine.find((m) => `own:${m.id}` === value);
    const builtin = builtins.find((b) => `builtin:${b.id}` === value);
    const fields = own
      ? { symptoms: own.symptoms, notes: own.notes }
      : builtin
        ? { symptoms: builtin.symptoms[l], notes: builtin.notes[l] }
        : null;
    if (fields) onApply(fields);
  };

  const saveCurrent = async () => {
    if (!current.symptoms.trim() && !current.notes.trim()) {
      toast.error(t("tpl_empty"));
      return;
    }
    const name = window.prompt(t("tpl_name_prompt"))?.trim();
    if (!name) return;
    const { error } = await supabase
      .from("consultation_templates")
      .insert({ name: name.slice(0, 120), symptoms: current.symptoms, notes: current.notes });
    if (error) return toast.error(error.message);
    toast.success(t("tpl_saved"));
    qc.invalidateQueries({ queryKey: ["consultation-templates", user?.id] });
  };

  const remove = async (id: string) => {
    if (!confirm(t("confirm_delete"))) return;
    const { error } = await supabase.from("consultation_templates").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["consultation-templates", user?.id] });
  };

  return (
    <div className="space-y-2 rounded-md border bg-muted/30 p-2">
      <div className="flex gap-2">
        <Select value="" onValueChange={choose}>
          <SelectTrigger className="flex-1" aria-label={t("tpl_pick")}>
            <SelectValue placeholder={t("tpl_pick")} />
          </SelectTrigger>
          <SelectContent>
            {mine.length > 0 && (
              <SelectGroup>
                <SelectLabel>{t("tpl_mine")}</SelectLabel>
                {mine.map((m) => (
                  <SelectItem key={m.id} value={`own:${m.id}`}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
            <SelectGroup>
              <SelectLabel>{t("tpl_builtin")}</SelectLabel>
              {builtins.map((b) => (
                <SelectItem key={b.id} value={`builtin:${b.id}`}>
                  {b.name[l]}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={saveCurrent}
          title={t("tpl_save")}
          aria-label={t("tpl_save")}
        >
          <BookmarkPlus className="h-4 w-4" />
        </Button>
      </div>
      {mine.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {mine.map((m) => (
            <span
              key={m.id}
              className="inline-flex items-center gap-1 rounded bg-background px-2 py-0.5 text-xs"
            >
              {m.name}
              <button
                type="button"
                onClick={() => remove(m.id)}
                aria-label={`${t("delete")} ${m.name}`}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t("tpl_hint")}</p>
    </div>
  );
}

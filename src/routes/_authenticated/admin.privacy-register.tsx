import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Lock, Pencil, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { useI18n, fmt } from "@/lib/i18n";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { listDeletionRequests } from "@/lib/my-data.functions";

// Registre des traitements (loi 18-07) et demandes de suppression de compte.
export const Route = createFileRoute("/_authenticated/admin/privacy-register")({
  component: PrivacyRegisterPage,
});

const TEXT_FIELDS = [
  "purpose",
  "legal_basis",
  "data_subjects",
  "data_categories",
  "recipients",
  "retention",
  "security_measures",
  "transfers_abroad",
] as const;

type Entry = {
  id?: string;
  code: string;
  name: string;
  sort_order: number;
} & Record<(typeof TEXT_FIELDS)[number], string>;

const EMPTY: Entry = {
  code: "",
  name: "",
  sort_order: 100,
  ...(Object.fromEntries(TEXT_FIELDS.map((f) => [f, ""])) as Record<
    (typeof TEXT_FIELDS)[number],
    string
  >),
};
const DELETION_GRACE_DAYS = 30;

function PrivacyRegisterPage() {
  const { t, lang } = useI18n();
  const { isPlatformAdmin, loading: authLoading, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const deletionsFn = useServerFn(listDeletionRequests);
  const [edit, setEdit] = useState<Entry | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authLoading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [authLoading, isPlatformAdmin, navigate]);

  const { data: entries, isLoading } = useQuery({
    queryKey: ["processing-register"],
    enabled: isPlatformAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("processing_register")
        .select("*")
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return data as Entry[];
    },
  });
  const { data: deletions } = useQuery({
    queryKey: ["deletion-requests"],
    enabled: isPlatformAdmin,
    queryFn: () => deletionsFn(),
  });

  const save = async () => {
    if (!edit || !edit.code.trim() || !edit.name.trim()) return toast.error(t("reg_required"));
    setSaving(true);
    const { id, ...row } = edit;
    const payload = { ...row, code: row.code.trim(), updated_by: user?.id ?? null };
    const { error } = id
      ? await supabase.from("processing_register").update(payload).eq("id", id)
      : await supabase.from("processing_register").insert(payload);
    setSaving(false);
    if (error) return toast.error(error.message);
    toast.success(t("saved"));
    setEdit(null);
    qc.invalidateQueries({ queryKey: ["processing-register"] });
  };

  const remove = async (entry: Entry) => {
    if (!entry.id || !confirm(fmt(t("reg_confirm_delete"), { name: entry.name }))) return;
    const { error } = await supabase.from("processing_register").delete().eq("id", entry.id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["processing-register"] });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{t("adm_tile_register")}</h1>
            <p className="text-sm text-muted-foreground">{t("reg_intro")}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to="/admin">{t("adm_back")}</Link>
          </Button>
          <Button onClick={() => setEdit({ ...EMPTY })}>
            <Plus className="h-4 w-4" /> {t("reg_new")}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin" />
      ) : (
        <div className="grid gap-3">
          {(entries ?? []).map((e) => (
            <Card key={e.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                <CardTitle className="text-base">
                  {e.name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">({e.code})</span>
                </CardTitle>
                <div className="flex gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setEdit(e)}
                    aria-label={t("reg_edit")}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => remove(e)}
                    aria-label={t("delete")}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[12rem_1fr]">
                  {TEXT_FIELDS.map((f) => (
                    <div key={f} className="contents">
                      <dt className="text-muted-foreground">{t(`reg_f_${f}`)}</dt>
                      <dd>{e[f] || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("reg_deletions")}</CardTitle>
        </CardHeader>
        <CardContent>
          {(deletions?.requests ?? []).length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("reg_no_deletions")}</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {deletions!.requests.map((r) => (
                <li key={r.id}>
                  <span className="font-medium">{r.full_name || r.id}</span>
                  {r.deletion_requested_at && (
                    <span className="text-muted-foreground">
                      {" · "}
                      {fmt(t("reg_deletion_line"), {
                        requested: formatDate(r.deletion_requested_at, lang),
                        due: formatDate(
                          new Date(
                            new Date(r.deletion_requested_at).getTime() +
                              DELETION_GRACE_DAYS * 86_400_000,
                          ),
                          lang,
                        ),
                      })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!edit} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{edit?.id ? t("reg_edit") : t("reg_new")}</DialogTitle>
          </DialogHeader>
          {edit && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-[1fr_2fr_6rem]">
                <div>
                  <Label>{t("reg_f_code")}</Label>
                  <Input
                    aria-label={t("reg_f_code")}
                    value={edit.code}
                    onChange={(e) => setEdit({ ...edit, code: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("reg_f_name")}</Label>
                  <Input
                    aria-label={t("reg_f_name")}
                    value={edit.name}
                    onChange={(e) => setEdit({ ...edit, name: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("sort_order")}</Label>
                  <Input
                    aria-label={t("sort_order")}
                    type="number"
                    value={edit.sort_order}
                    onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) || 0 })}
                  />
                </div>
              </div>
              {TEXT_FIELDS.map((f) => (
                <div key={f}>
                  <Label>{t(`reg_f_${f}`)}</Label>
                  <Textarea
                    aria-label={t(`reg_f_${f}`)}
                    rows={2}
                    value={edit[f]}
                    onChange={(e) => setEdit({ ...edit, [f]: e.target.value })}
                  />
                </div>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEdit(null)}>
              {t("cancel")}
            </Button>
            <Button onClick={save} disabled={saving}>
              {t("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

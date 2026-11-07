import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import { RichEditor } from "@/components/blog/LazyRichEditor";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth";
import {
  adminDeleteHelpArticle,
  adminListHelpArticles,
  adminUpsertHelpArticle,
} from "@/lib/help.functions";
import {
  HELP_AUDIENCES,
  HELP_CATEGORIES,
  isValidHelpSlug,
  type HelpAudience,
  type HelpCategory,
} from "@/lib/help";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin/aide")({
  component: AdminHelpPage,
});

type Lang3 = "fr" | "ar" | "en";

type Draft = {
  id?: string;
  slug: string;
  audience: HelpAudience;
  category: HelpCategory;
  route: string;
  position: number;
  status: "draft" | "published";
  title_fr: string;
  title_ar: string;
  title_en: string;
  summary_fr: string;
  summary_ar: string;
  summary_en: string;
  body_fr: string;
  body_ar: string;
  body_en: string;
};

const EMPTY: Draft = {
  slug: "",
  audience: "all",
  category: "guide",
  route: "",
  position: 100,
  status: "draft",
  title_fr: "",
  title_ar: "",
  title_en: "",
  summary_fr: "",
  summary_ar: "",
  summary_en: "",
  body_fr: "",
  body_ar: "",
  body_en: "",
};

function AdminHelpPage() {
  const { t } = useI18n();
  const { isPlatformAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !isPlatformAdmin) navigate({ to: "/dashboard" });
  }, [loading, isPlatformAdmin, navigate]);

  const qc = useQueryClient();
  const listFn = useServerFn(adminListHelpArticles);
  const deleteFn = useServerFn(adminDeleteHelpArticle);
  const q = useQuery({
    queryKey: ["admin-help"],
    queryFn: () => listFn(),
    enabled: isPlatformAdmin,
  });
  const [editing, setEditing] = useState<Draft | null>(null);

  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("admin_help_deleted"));
      qc.invalidateQueries({ queryKey: ["admin-help"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = q.data?.articles ?? [];

  return (
    <div className="container mx-auto max-w-6xl py-6">
      <PageHeader
        title={t("admin_help_title")}
        description={t("admin_help_desc")}
        icon={BookOpen}
        actions={
          <Button onClick={() => setEditing({ ...EMPTY })}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            {t("admin_help_new")}
          </Button>
        }
      />

      {q.isLoading ? (
        <LoadingState rows={5} />
      ) : q.isError ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={BookOpen} title={t("admin_help_empty")} />
      ) : (
        <Card className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("admin_help_title_field")}</TableHead>
                <TableHead>{t("admin_help_audience")}</TableHead>
                <TableHead>{t("admin_help_route")}</TableHead>
                <TableHead>{t("admin_help_status")}</TableHead>
                <TableHead className="text-end">
                  <span className="sr-only">{t("admin_help_edit")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <div className="font-medium">{a.title_fr}</div>
                    <div className="text-xs text-muted-foreground">
                      <bdi>{a.slug}</bdi>
                      {!a.title_ar && " · AR ✗"}
                    </div>
                  </TableCell>
                  <TableCell>
                    {a.category === "guide"
                      ? t(`help_audience_${a.audience}`)
                      : t(`help_category_${a.category}`)}
                  </TableCell>
                  <TableCell>
                    <bdi className="text-xs">{a.route ?? "—"}</bdi>
                  </TableCell>
                  <TableCell>
                    <Badge variant={a.status === "published" ? "default" : "outline"}>
                      {a.status === "published" ? t("admin_help_published") : t("admin_help_draft")}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-end">
                    {a.status === "published" && (
                      <Button asChild size="sm" variant="ghost">
                        <Link to="/aide/$slug" params={{ slug: a.slug }}>
                          {t("admin_help_view")}
                        </Link>
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("admin_help_edit")}
                      onClick={() =>
                        setEditing({
                          ...EMPTY,
                          ...Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v ?? ""])),
                          id: a.id,
                          position: a.position,
                          audience: a.audience as HelpAudience,
                          category: a.category as HelpCategory,
                          status: a.status as Draft["status"],
                        } as Draft)
                      }
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("delete")}
                      onClick={() => confirm(t("admin_help_confirm_delete")) && remove.mutate(a.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {editing && (
        <ArticleDialog
          draft={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["admin-help"] });
          }}
        />
      )}
    </div>
  );
}

function ArticleDialog({
  draft,
  onClose,
  onSaved,
}: {
  draft: Draft;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const saveFn = useServerFn(adminUpsertHelpArticle);
  const [d, setD] = useState<Draft>(draft);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((prev) => ({ ...prev, [k]: v }));

  const slugError = d.slug && !isValidHelpSlug(d.slug);
  const routeError = d.route && !/^\/[a-z0-9/_-]*$/.test(d.route);
  const frMissing = !d.title_fr.trim() || !d.body_fr.replace(/<[^>]*>/g, "").trim();

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          id: d.id,
          slug: d.slug,
          audience: d.audience,
          category: d.category,
          route: d.route.trim() || null,
          position: d.position,
          status: d.status,
          title_fr: d.title_fr.trim(),
          title_ar: d.title_ar,
          title_en: d.title_en,
          summary_fr: d.summary_fr,
          summary_ar: d.summary_ar,
          summary_en: d.summary_en,
          body_fr: d.body_fr,
          body_ar: d.body_ar,
          body_en: d.body_en,
        },
      }),
    onSuccess: () => {
      toast.success(t("admin_help_saved"));
      onSaved();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(v) => !v && !save.isPending && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{d.id ? t("admin_help_edit") : t("admin_help_new")}</DialogTitle>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="ha-slug">{t("admin_help_slug")}</Label>
            <Input
              id="ha-slug"
              value={d.slug}
              onChange={(e) => set("slug", e.target.value.trim().toLowerCase())}
              dir="ltr"
            />
            {slugError && <p className="text-xs text-destructive">a-z, 0-9, -</p>}
          </div>
          <div className="space-y-1.5">
            <Label>{t("admin_help_audience")}</Label>
            <Select value={d.audience} onValueChange={(v) => set("audience", v as HelpAudience)}>
              <SelectTrigger aria-label={t("admin_help_audience")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HELP_AUDIENCES.map((a) => (
                  <SelectItem key={a} value={a}>
                    {t(`help_audience_${a}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t("admin_help_category")}</Label>
            <Select value={d.category} onValueChange={(v) => set("category", v as HelpCategory)}>
              <SelectTrigger aria-label={t("admin_help_category")}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HELP_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t(`help_category_${c}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="ha-route">{t("admin_help_route")}</Label>
            <Input
              id="ha-route"
              value={d.route}
              onChange={(e) => set("route", e.target.value.trim())}
              placeholder="/appointments"
              dir="ltr"
            />
            <p
              className={routeError ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
            >
              {t("admin_help_route_hint")}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ha-pos">{t("admin_help_position")}</Label>
              <Input
                id="ha-pos"
                type="number"
                min={0}
                value={d.position}
                onChange={(e) => set("position", Math.max(0, Number(e.target.value) || 0))}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("admin_help_status")}</Label>
              <Select value={d.status} onValueChange={(v) => set("status", v as Draft["status"])}>
                <SelectTrigger aria-label={t("admin_help_status")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">{t("admin_help_draft")}</SelectItem>
                  <SelectItem value="published">{t("admin_help_published")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <Tabs defaultValue="fr" className="mt-2">
          <TabsList>
            <TabsTrigger value="fr">Français</TabsTrigger>
            <TabsTrigger value="ar">العربية</TabsTrigger>
            <TabsTrigger value="en">English</TabsTrigger>
          </TabsList>
          {(["fr", "ar", "en"] as Lang3[]).map((l) => (
            <TabsContent key={l} value={l} className="space-y-3" dir={l === "ar" ? "rtl" : "ltr"}>
              <div className="space-y-1.5">
                <Label htmlFor={`ha-title-${l}`}>{t("admin_help_title_field")}</Label>
                <Input
                  id={`ha-title-${l}`}
                  value={d[`title_${l}`]}
                  onChange={(e) => set(`title_${l}`, e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`ha-summary-${l}`}>{t("admin_help_summary")}</Label>
                <Textarea
                  id={`ha-summary-${l}`}
                  rows={2}
                  value={d[`summary_${l}`]}
                  onChange={(e) => set(`summary_${l}`, e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t("admin_help_body")}</Label>
                <RichEditor value={d[`body_${l}`]} onChange={(html) => set(`body_${l}`, html)} />
              </div>
            </TabsContent>
          ))}
        </Tabs>

        {frMissing && <p className="text-sm text-warning-ink">{t("admin_help_fr_required")}</p>}
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            {t("cancel")}
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || frMissing || !d.slug || Boolean(slugError || routeError)}
          >
            {t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

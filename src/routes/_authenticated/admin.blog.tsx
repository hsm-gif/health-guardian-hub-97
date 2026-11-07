import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listAllPosts,
  listMyPosts,
  upsertPost,
  deletePost,
  getPostBySlug,
} from "@/lib/blog.functions";
import { useAuth } from "@/lib/auth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RichEditor } from "@/components/blog/LazyRichEditor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  Newspaper,
  Plus,
  Trash2,
  Edit3,
  ArrowLeft,
  Sparkles,
  Loader2,
  ImageIcon,
} from "lucide-react";
import { AiArticleDialog, type GeneratedArticle } from "@/components/blog/AiArticleDialog";
import { AiUsageWidget } from "@/components/AiUsageWidget";
import { generateBlogImage } from "@/lib/blog-ai.functions";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";
import { formatDate } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/blog")({
  component: AdminBlog,
});

function AdminBlog() {
  const { t, lang } = useI18n();
  const { isPlatformAdmin, isDoctor, isSupplier, loading } = useAuth();
  const canAuthor = isPlatformAdmin || isDoctor || isSupplier;
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !canAuthor) navigate({ to: "/dashboard" });
  }, [loading, canAuthor, navigate]);

  const listFn = useServerFn(isPlatformAdmin ? listAllPosts : listMyPosts);
  const upsertFn = useServerFn(upsertPost);
  const deleteFn = useServerFn(deletePost);
  const getFn = useServerFn(getPostBySlug);
  const generateImageFn = useServerFn(generateBlogImage);
  const qc = useQueryClient();
  const [aiOpen, setAiOpen] = useState(false);
  const [genImgPending, setGenImgPending] = useState(false);

  const [editing, setEditing] = useState<null | {
    id?: string;
    slug: string;
    title: string;
    excerpt: string;
    cover_url: string;
    content_md: string;
    tags: string;
    seo_title: string;
    seo_description: string;
    status: "draft" | "published" | "archived";
  }>(null);

  const { data } = useQuery({
    queryKey: ["admin", "blog", "list", isPlatformAdmin ? "all" : "mine"],
    queryFn: () => listFn(),
    enabled: canAuthor,
  });

  const saveMut = useMutation({
    mutationFn: () => {
      if (!editing) throw new Error("nothing");
      return upsertFn({
        data: {
          id: editing.id,
          slug: editing.slug,
          title: editing.title,
          excerpt: editing.excerpt || null,
          cover_url: editing.cover_url || null,
          content_md: editing.content_md,
          tags: editing.tags
            .split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
          seo_title: editing.seo_title || null,
          seo_description: editing.seo_description || null,
          status: editing.status,
        },
      });
    },
    onSuccess: () => {
      toast.success(t("admin_help_saved"));
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin", "blog", "list"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success(t("admin_help_deleted"));
      qc.invalidateQueries({ queryKey: ["admin", "blog", "list"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const startEdit = async (slug?: string) => {
    if (!slug) {
      setEditing({
        slug: "",
        title: "",
        excerpt: "",
        cover_url: "",
        content_md: "",
        tags: "",
        seo_title: "",
        seo_description: "",
        status: "draft",
      });
      return;
    }
    const { post } = await getFn({ data: { slug } });
    if (!post) return;
    setEditing({
      id: post.id,
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt ?? "",
      cover_url: post.cover_url ?? "",
      content_md: post.content_md,
      tags: post.tags.join(", "),
      seo_title: post.seo_title ?? "",
      seo_description: post.seo_description ?? "",
      status: post.status,
    });
  };

  if (editing) {
    return (
      <>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
              <ArrowLeft className="me-2 h-4 w-4" /> {t("blog_back_list")}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setAiOpen(true)}>
              <Sparkles className="me-2 h-4 w-4" /> {t("blog_generate_ai")}
            </Button>
          </div>

          <AiUsageWidget compact />

          <Card>
            <CardContent className="space-y-4 p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>{t("admin_help_title_field")}</Label>
                  <Input
                    aria-label={t("admin_help_title_field")}
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("cm_slug_label")}</Label>
                  <Input
                    aria-label={t("cm_slug_label")}
                    value={editing.slug}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                      })
                    }
                  />
                </div>
              </div>
              <div>
                <Label>{t("blog_excerpt")}</Label>
                <Textarea
                  aria-label={t("blog_excerpt")}
                  rows={2}
                  value={editing.excerpt}
                  onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <Label>{t("blog_cover_url")}</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={genImgPending}
                    onClick={async () => {
                      const prompt = editing.title || editing.excerpt;
                      if (!prompt || prompt.trim().length < 3) {
                        toast.error(t("blog_need_title"));
                        return;
                      }
                      setGenImgPending(true);
                      try {
                        const res = await generateImageFn({ data: { prompt } });
                        setEditing((prev) => (prev ? { ...prev, cover_url: res.url } : prev));
                        toast.success(t("blog_cover_done"));
                        qc.invalidateQueries({ queryKey: ["ai-usage", "me"] });
                      } catch (e) {
                        toast.error((e as Error).message);
                      } finally {
                        setGenImgPending(false);
                      }
                    }}
                  >
                    {genImgPending ? (
                      <Loader2 className="me-2 h-4 w-4 animate-spin" />
                    ) : (
                      <ImageIcon className="me-2 h-4 w-4" />
                    )}
                    {t("blog_generate_cover")}
                  </Button>
                </div>
                <Input
                  value={editing.cover_url}
                  onChange={(e) => setEditing({ ...editing, cover_url: e.target.value })}
                  placeholder={t("blog_cover_placeholder")}
                />
                {editing.cover_url && (
                  <img
                    src={editing.cover_url}
                    alt=""
                    className="mt-2 h-32 w-full rounded-md object-cover"
                  />
                )}
              </div>
              <div>
                <Label>{t("admin_help_body")}</Label>
                <RichEditor
                  value={editing.content_md}
                  onChange={(html) => setEditing({ ...editing, content_md: html })}
                  placeholder={t("blog_content_placeholder")}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>{t("blog_tags")}</Label>
                  <Input
                    aria-label={t("blog_tags")}
                    value={editing.tags}
                    onChange={(e) => setEditing({ ...editing, tags: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("dash_status")}</Label>
                  <Select
                    value={editing.status}
                    onValueChange={(v) =>
                      setEditing({
                        ...editing,
                        status: v as "draft" | "published" | "archived",
                      })
                    }
                  >
                    <SelectTrigger aria-label={t("dash_status")}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">{t("dr_status_draft")}</SelectItem>
                      <SelectItem value="published">{t("admin_help_published")}</SelectItem>
                      <SelectItem value="archived">{t("st_archived")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label>{t("blog_seo_title")}</Label>
                  <Input
                    aria-label={t("blog_seo_title")}
                    value={editing.seo_title}
                    onChange={(e) => setEditing({ ...editing, seo_title: e.target.value })}
                  />
                </div>
                <div>
                  <Label>{t("blog_seo_desc")}</Label>
                  <Input
                    aria-label={t("blog_seo_desc")}
                    value={editing.seo_description}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        seo_description: e.target.value,
                      })
                    }
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setEditing(null)}>
                  {t("cancel")}
                </Button>
                <Button onClick={() => saveMut.mutate()} disabled={saveMut.isPending}>
                  {t("save")}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
        <AiArticleDialog
          open={aiOpen}
          onOpenChange={setAiOpen}
          onGenerated={(a: GeneratedArticle) => {
            setEditing((prev) =>
              prev
                ? {
                    ...prev,
                    title: a.title,
                    slug: a.slug || prev.slug,
                    excerpt: a.excerpt,
                    content_md: a.content_md,
                    tags: a.tags.join(", "),
                    seo_title: a.seo_title,
                    seo_description: a.seo_description,
                  }
                : prev,
            );
            qc.invalidateQueries({ queryKey: ["ai-usage", "me"] });
          }}
        />
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">
            <Newspaper className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">{t("landing_nav_blog")}</h1>
            <p className="text-sm text-muted-foreground">{t("blog_admin_subtitle")}</p>
          </div>
        </div>
        <Button onClick={() => startEdit()}>
          <Plus className="me-2 h-4 w-4" /> {t("admin_help_new")}
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-start">
              <tr>
                <th className="p-3">{t("admin_help_title_field")}</th>
                <th className="p-3">{t("dash_status")}</th>
                <th className="p-3">{t("blog_tags_col")}</th>
                <th className="p-3">{t("blog_updated_col")}</th>
                <th className="p-3"></th>
              </tr>
            </thead>
            <tbody>
              {(data?.posts ?? []).map((p) => (
                <tr key={p.id} className="border-b last:border-b-0">
                  <td className="p-3 font-medium">{p.title}</td>
                  <td className="p-3">
                    <Badge
                      variant={
                        p.status === "published"
                          ? "default"
                          : p.status === "draft"
                            ? "secondary"
                            : "outline"
                      }
                    >
                      {statusLabel(t, p.status)}
                    </Badge>
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">{(p.tags ?? []).join(", ")}</td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {formatDate(p.updated_at, lang)}
                  </td>
                  <td className="p-3 text-end">
                    <Button
                      aria-label={t("edit")}
                      variant="ghost"
                      size="icon"
                      onClick={() => startEdit(p.slug)}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("delete")}
                      onClick={() => {
                        if (confirm(t("blog_confirm_delete"))) delMut.mutate(p.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!data?.posts.length && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-muted-foreground">
                    {t("blog_admin_empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}

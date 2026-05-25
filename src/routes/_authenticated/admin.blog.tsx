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
import { RichEditor } from "@/components/blog/RichEditor";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Newspaper, Plus, Trash2, Edit3, ArrowLeft, Sparkles, Loader2, ImageIcon } from "lucide-react";
import { AiArticleDialog, type GeneratedArticle } from "@/components/blog/AiArticleDialog";
import { AiUsageWidget } from "@/components/AiUsageWidget";
import { generateBlogImage } from "@/lib/blog-ai.functions";

export const Route = createFileRoute("/_authenticated/admin/blog")({
  component: AdminBlog,
});

function AdminBlog() {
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
            .map((t) => t.trim())
            .filter(Boolean),
          seo_title: editing.seo_title || null,
          seo_description: editing.seo_description || null,
          status: editing.status,
        },
      });
    },
    onSuccess: () => {
      toast.success("Article enregistré");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin", "blog", "list"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Article supprimé");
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
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setEditing(null)}
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Retour à la liste
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setAiOpen(true)}
          >
            <Sparkles className="mr-2 h-4 w-4" /> Générer avec l'IA
          </Button>
        </div>

        <AiUsageWidget compact />

        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Titre</Label>
                <Input
                  value={editing.title}
                  onChange={(e) =>
                    setEditing({ ...editing, title: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Slug</Label>
                <Input
                  value={editing.slug}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      slug: e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9-]/g, "-"),
                    })
                  }
                />
              </div>
            </div>
            <div>
              <Label>Extrait</Label>
              <Textarea
                rows={2}
                value={editing.excerpt}
                onChange={(e) =>
                  setEditing({ ...editing, excerpt: e.target.value })
                }
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label>Image de couverture (URL)</Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={genImgPending}
                  onClick={async () => {
                    const prompt = editing.title || editing.excerpt;
                    if (!prompt || prompt.trim().length < 3) {
                      toast.error("Renseignez d'abord un titre ou un extrait.");
                      return;
                    }
                    setGenImgPending(true);
                    try {
                      const res = await generateImageFn({ data: { prompt } });
                      setEditing((prev) =>
                        prev ? { ...prev, cover_url: res.url } : prev,
                      );
                      toast.success("Image de couverture générée");
                      qc.invalidateQueries({ queryKey: ["ai-usage", "me"] });
                    } catch (e) {
                      toast.error((e as Error).message);
                    } finally {
                      setGenImgPending(false);
                    }
                  }}
                >
                  {genImgPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <ImageIcon className="mr-2 h-4 w-4" />
                  )}
                  Générer la couverture IA
                </Button>
              </div>
              <Input
                value={editing.cover_url}
                onChange={(e) =>
                  setEditing({ ...editing, cover_url: e.target.value })
                }
                placeholder="https://… ou utilisez le bouton IA"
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
              <Label>Contenu</Label>
              <RichEditor
                value={editing.content_md}
                onChange={(html) =>
                  setEditing({ ...editing, content_md: html })
                }
                placeholder="Rédigez un article professionnel : titres, images, vidéos…"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Tags (séparés par virgule)</Label>
                <Input
                  value={editing.tags}
                  onChange={(e) =>
                    setEditing({ ...editing, tags: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>Statut</Label>
                <Select
                  value={editing.status}
                  onValueChange={(v) =>
                    setEditing({
                      ...editing,
                      status: v as "draft" | "published" | "archived",
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Brouillon</SelectItem>
                    <SelectItem value="published">Publié</SelectItem>
                    <SelectItem value="archived">Archivé</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>SEO — titre</Label>
                <Input
                  value={editing.seo_title}
                  onChange={(e) =>
                    setEditing({ ...editing, seo_title: e.target.value })
                  }
                />
              </div>
              <div>
                <Label>SEO — description</Label>
                <Input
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
              <Button
                variant="outline"
                onClick={() => setEditing(null)}
              >
                Annuler
              </Button>
              <Button
                onClick={() => saveMut.mutate()}
                disabled={saveMut.isPending}
              >
                Enregistrer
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
    </div>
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
            <h1 className="text-2xl font-bold">Blog</h1>
            <p className="text-sm text-muted-foreground">
              Rédaction et publication des articles.
            </p>
          </div>
        </div>
        <Button onClick={() => startEdit()}>
          <Plus className="mr-2 h-4 w-4" /> Nouvel article
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left">
              <tr>
                <th className="p-3">Titre</th>
                <th className="p-3">Statut</th>
                <th className="p-3">Tags</th>
                <th className="p-3">Mis à jour</th>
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
                      {p.status}
                    </Badge>
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {(p.tags ?? []).join(", ")}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {new Date(p.updated_at).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="p-3 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => startEdit(p.slug)}
                    >
                      <Edit3 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        if (confirm("Supprimer cet article ?"))
                          delMut.mutate(p.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
              {!data?.posts.length && (
                <tr>
                  <td
                    colSpan={5}
                    className="p-8 text-center text-muted-foreground"
                  >
                    Aucun article. Créez le premier !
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

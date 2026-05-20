import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Check, ArrowLeft } from "lucide-react";
import { listTemplates, applyTemplate } from "@/lib/storefront-templates.functions";

export const Route = createFileRoute("/_authenticated/storefronts_/$id/templates")({
  component: TemplatesPage,
});

type Template = {
  slug: string;
  name: string;
  description: string | null;
  preview_image_url: string | null;
  category: string | null;
};

function TemplatesPage() {
  const { id } = useParams({ from: "/_authenticated/storefronts_/$id/templates" });
  const list = useServerFn(listTemplates);
  const apply = useServerFn(applyTemplate);
  const [items, setItems] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [applying, setApplying] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  useEffect(() => {
    list({})
      .then((r) => setItems(r.templates as Template[]))
      .finally(() => setLoading(false));
  }, []);

  const cats = Array.from(new Set(items.map((t) => t.category).filter(Boolean) as string[]));
  const filtered = filter === "all" ? items : items.filter((t) => t.category === filter);

  const onApply = async (slug: string) => {
    if (!confirm("Appliquer ce template ? Cela écrasera votre theme actuel.")) return;
    setApplying(slug);
    try {
      await apply({ data: { storefrontId: id, slug } });
      toast.success("Template appliqué");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erreur");
    } finally {
      setApplying(null);
    }
  };

  return (
    <div className="container mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Galerie de templates</h1>
        <Button variant="ghost" size="sm" asChild>
          <Link to="/storefronts/$id/edit" params={{ id }}>
            <ArrowLeft className="h-4 w-4" /> Retour
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Badge
          variant={filter === "all" ? "default" : "outline"}
          className="cursor-pointer"
          onClick={() => setFilter("all")}
        >
          Tous
        </Badge>
        {cats.map((c) => (
          <Badge
            key={c}
            variant={filter === c ? "default" : "outline"}
            className="cursor-pointer"
            onClick={() => setFilter(c)}
          >
            {c}
          </Badge>
        ))}
      </div>

      {loading && <Loader2 className="h-6 w-6 animate-spin" />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((t) => (
          <Card key={t.slug} className="overflow-hidden">
            {t.preview_image_url ? (
              <img src={t.preview_image_url} alt={t.name} className="h-40 w-full object-cover" />
            ) : (
              <div className="h-40 w-full bg-gradient-to-br from-primary/20 to-primary/5" />
            )}
            <CardContent className="space-y-2 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{t.name}</div>
                  {t.category && (
                    <Badge variant="secondary" className="mt-1 text-xs">
                      {t.category}
                    </Badge>
                  )}
                </div>
              </div>
              {t.description && (
                <p className="text-sm text-muted-foreground line-clamp-2">{t.description}</p>
              )}
              <Button
                size="sm"
                className="w-full"
                disabled={applying === t.slug}
                onClick={() => onApply(t.slug)}
              >
                {applying === t.slug ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Appliquer
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {!loading && filtered.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            Aucun template disponible pour cette catégorie.
          </CardContent>
        </Card>
      )}
    </div>
  );
}

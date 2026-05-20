import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, ExternalLink, Edit3, Trash2, Loader2, BarChart3, Palette, FlaskConical, Activity, Megaphone } from "lucide-react";
import { listMyStorefronts, deleteStorefront } from "@/lib/storefronts.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/storefronts")({
  component: MyStorefrontsPage,
});

type Row = Awaited<ReturnType<typeof listMyStorefronts>>["storefronts"][number];

function MyStorefrontsPage() {
  const list = useServerFn(listMyStorefronts);
  const del = useServerFn(deleteStorefront);
  const [items, setItems] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = () => {
    setLoading(true);
    list({})
      .then((r) => setItems(r.storefronts))
      .finally(() => setLoading(false));
  };

  useEffect(refresh, []);

  const onDelete = async (id: string) => {
    if (!confirm("Supprimer cette boutique ?")) return;
    await del({ data: { id } });
    toast.success("Supprimée");
    refresh();
  };

  return (
    <div className="container mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Mes boutiques</h1>
          <p className="text-sm text-muted-foreground">
            Landing pages produits et services générées par IA.
          </p>
        </div>
        <Button asChild>
          <Link to="/storefronts/new">
            <Plus className="h-4 w-4" /> Nouvelle boutique
          </Link>
        </Button>
      </div>

      {loading && <Loader2 className="h-6 w-6 animate-spin" />}

      {!loading && items.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            Aucune boutique. Créez votre première landing page.
          </CardContent>
        </Card>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((s) => (
          <Card key={s.id}>
            <CardContent className="space-y-2 p-4">
              {s.hero_image_url && (
                <img
                  src={s.hero_image_url}
                  alt={s.title}
                  className="h-32 w-full rounded object-cover"
                />
              )}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{s.title}</div>
                  <div className="text-xs text-muted-foreground">/p/{s.slug}</div>
                </div>
                <Badge variant={s.status === "published" ? "default" : "secondary"}>
                  {s.status}
                </Badge>
              </div>
              <div className="text-sm">
                {(s.price_cents / 100).toLocaleString()} {s.currency} ·{" "}
                {s.kind === "product" ? "Produit" : "Service"}
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/edit" params={{ id: s.id }}>
                    <Edit3 className="h-4 w-4" /> Éditer
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/analytics" params={{ id: s.id }}>
                    <BarChart3 className="h-4 w-4" /> Stats
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/templates" params={{ id: s.id }}>
                    <Palette className="h-4 w-4" /> Templates
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/experiments" params={{ id: s.id }}>
                    <FlaskConical className="h-4 w-4" /> A/B
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/events" params={{ id: s.id }}>
                    <Activity className="h-4 w-4" /> Events
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/marketing" params={{ id: s.id }}>
                    <Megaphone className="h-4 w-4" /> Marketing
                  </Link>
                </Button>
                {s.status === "published" && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/p/${s.slug}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" /> Voir
                    </a>
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => onDelete(s.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

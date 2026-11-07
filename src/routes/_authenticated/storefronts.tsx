import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Plus,
  ExternalLink,
  Edit3,
  Trash2,
  Loader2,
  BarChart3,
  Palette,
  FlaskConical,
  Activity,
  Megaphone,
} from "lucide-react";
import { listMyStorefronts, deleteStorefront } from "@/lib/storefronts.functions";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { statusLabel } from "@/lib/status-labels";

export const Route = createFileRoute("/_authenticated/storefronts")({
  component: MyStorefrontsPage,
});

type Row = Awaited<ReturnType<typeof listMyStorefronts>>["storefronts"][number];

function MyStorefrontsPage() {
  const { t } = useI18n();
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
    if (!confirm(t("sl_confirm_delete"))) return;
    await del({ data: { id } });
    toast.success(t("sl_deleted"));
    refresh();
  };

  return (
    <div className="container mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t("nav_storefronts")}</h1>
          <p className="text-sm text-muted-foreground">{t("sl_subtitle")}</p>
        </div>
        <Button asChild>
          <Link to="/storefronts/new">
            <Plus className="h-4 w-4" /> {t("sfe_new")}
          </Link>
        </Button>
      </div>

      {loading && <Loader2 className="h-6 w-6 animate-spin" />}

      {!loading && items.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            {t("sl_none")}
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
                  {statusLabel(t, s.status)}
                </Badge>
              </div>
              <div className="text-sm">
                {(s.price_cents / 100).toLocaleString()} {s.currency} ·{" "}
                {s.kind === "product" ? t("product") : t("cm_service")}
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/edit" params={{ id: s.id }}>
                    <Edit3 className="h-4 w-4" /> {t("sl_edit")}
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/analytics" params={{ id: s.id }}>
                    <BarChart3 className="h-4 w-4" /> {t("sl_stats")}
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/templates" params={{ id: s.id }}>
                    <Palette className="h-4 w-4" /> {t("sl_templates")}
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/experiments" params={{ id: s.id }}>
                    <FlaskConical className="h-4 w-4" /> A/B
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/events" params={{ id: s.id }}>
                    <Activity className="h-4 w-4" /> {t("sl_events")}
                  </Link>
                </Button>
                <Button size="sm" variant="outline" asChild>
                  <Link to="/storefronts/$id/marketing" params={{ id: s.id }}>
                    <Megaphone className="h-4 w-4" /> {t("ca_cat_marketing")}
                  </Link>
                </Button>
                {s.status === "published" && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={`/p/${s.slug}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" /> {t("common_view")}
                    </a>
                  </Button>
                )}
                <Button
                  aria-label={t("delete")}
                  size="sm"
                  variant="ghost"
                  onClick={() => onDelete(s.id)}
                >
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

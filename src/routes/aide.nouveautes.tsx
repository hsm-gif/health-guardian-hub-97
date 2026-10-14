import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, MonitorDown, Sparkles } from "lucide-react";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { listWhatsNew } from "@/lib/help.functions";
import { localizedField } from "@/lib/help";
import { fmt, useI18n } from "@/lib/i18n";
import { SITE_BASE_URL } from "@/lib/seo-jsonld";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/aide/nouveautes")({
  // ?version=x.y.z highlights the release the desktop app just installed.
  validateSearch: (s: Record<string, unknown>): { version?: string } => ({
    version:
      typeof s.version === "string" && /^\d+\.\d+\.\d+/.test(s.version)
        ? s.version.slice(0, 32)
        : undefined,
  }),
  component: withPublicLayout(WhatsNewPage),
  head: () => ({
    meta: [
      { title: "Nouveautés — MediLink" },
      {
        name: "description",
        content: "Les dernières évolutions de MediLink et de l'application de bureau.",
      },
    ],
    links: [{ rel: "canonical", href: `${SITE_BASE_URL}/aide/nouveautes` }],
  }),
});

function WhatsNewPage() {
  const { t, lang } = useI18n();
  const { version } = Route.useSearch();
  const fn = useServerFn(listWhatsNew);
  const q = useQuery({ queryKey: ["whats-new"], queryFn: () => fn() });
  const dateFmt = new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "fr-DZ", { dateStyle: "long" });
  const releases = q.data?.releases ?? [];
  const news = q.data?.news ?? [];

  return (
    <div className="container mx-auto max-w-3xl px-4 py-10">
      <Link
        to="/aide"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /> {t("help_back")}
      </Link>
      <h1 className="mt-6 text-3xl font-bold tracking-tight">{t("help_whats_new_title")}</h1>
      <p className="mt-2 text-muted-foreground">{t("help_whats_new_subtitle")}</p>

      <div className="mt-8 space-y-4">
        {q.isLoading ? (
          <LoadingState rows={3} />
        ) : q.isError ? (
          <ErrorState onRetry={() => q.refetch()} />
        ) : releases.length === 0 && news.length === 0 ? (
          <EmptyState icon={Sparkles} title={t("help_whats_new_empty")} />
        ) : (
          <>
            {news.map((n) => (
              <Link key={n.id} to="/aide/$slug" params={{ slug: n.slug }} className="block">
                <Card className="p-5 transition hover:border-primary">
                  <Badge variant="secondary">{t("help_category_whats_new")}</Badge>
                  <h2 className="mt-2 font-semibold">{localizedField(n, "title", lang)}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {localizedField(n, "summary", lang)}
                  </p>
                </Card>
              </Link>
            ))}
            {releases.map((r) => {
              const notes = (lang === "ar" && r.release_notes_ar) || r.release_notes_fr;
              const current = r.version === version;
              return (
                <Card
                  key={`${r.platform}-${r.version}`}
                  className={cn("p-5", current && "border-primary ring-1 ring-primary")}
                  aria-current={current ? "true" : undefined}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <MonitorDown className="h-4 w-4 text-primary" aria-hidden="true" />
                    <h2 className="font-semibold">
                      <bdi>{fmt(t("help_desktop_release"), { version: r.version })}</bdi>
                    </h2>
                    <Badge variant="outline">{t(`help_platform_${r.platform}`)}</Badge>
                    {current && <Badge>{t("help_current_version")}</Badge>}
                  </div>
                  {r.published_at && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {dateFmt.format(new Date(r.published_at))}
                    </p>
                  )}
                  {notes && <p className="mt-3 whitespace-pre-line text-sm">{notes}</p>}
                </Card>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

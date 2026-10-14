import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, LifeBuoy, MonitorDown, PlayCircle, Search, Sparkles } from "lucide-react";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { EmptyState, ErrorState, LoadingState } from "@/components/common/PageStates";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { listHelpArticles } from "@/lib/help.functions";
import { localizedField, type HelpArticleSummary, type HelpAudience } from "@/lib/help";
import { fmt, useI18n } from "@/lib/i18n";
import { SITE_BASE_URL } from "@/lib/seo-jsonld";
import { cn } from "@/lib/utils";

const FILTERS: HelpAudience[] = ["all", "patient", "doctor", "clinic", "lab", "supplier"];

type Search = { q?: string; audience?: HelpAudience; source?: "desktop"; version?: string };

export const Route = createFileRoute("/aide/")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    q: typeof s.q === "string" && s.q.trim() ? s.q.slice(0, 100) : undefined,
    audience:
      FILTERS.includes(s.audience as HelpAudience) && s.audience !== "all"
        ? (s.audience as HelpAudience)
        : undefined,
    source: s.source === "desktop" ? "desktop" : undefined,
    version:
      typeof s.version === "string" && /^\d+\.\d+\.\d+/.test(s.version)
        ? s.version.slice(0, 32)
        : undefined,
  }),
  component: withPublicLayout(HelpCenterPage),
  head: () => ({
    meta: [
      { title: "Centre d'aide — MediLink" },
      {
        name: "description",
        content:
          "Guides pas à pas MediLink : rendez-vous, dossier patient, téléconsultation, laboratoire, paiement et application de bureau.",
      },
      { property: "og:title", content: "Centre d'aide — MediLink" },
      { property: "og:url", content: `${SITE_BASE_URL}/aide` },
    ],
    links: [{ rel: "canonical", href: `${SITE_BASE_URL}/aide` }],
  }),
});

function HelpCenterPage() {
  const { t, lang } = useI18n();
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/aide/" });
  const listFn = useServerFn(listHelpArticles);
  const [query, setQuery] = useState(search.q ?? "");

  // Debounced: the URL keeps the search so results can be shared or bookmarked.
  useEffect(() => {
    const id = window.setTimeout(() => {
      const q = query.trim() || undefined;
      if (q !== search.q) navigate({ search: (prev) => ({ ...prev, q }), replace: true });
    }, 350);
    return () => window.clearTimeout(id);
  }, [query, search.q, navigate]);

  const articles = useQuery({
    queryKey: ["help-articles", search.audience ?? "all", search.q ?? ""],
    queryFn: () => listFn({ data: { audience: search.audience, q: search.q } }),
  });

  const list = articles.data?.articles ?? [];
  // Coming from MediLink Desktop: its guides first.
  const ordered =
    search.source === "desktop"
      ? [
          ...list.filter((a) => a.category === "desktop"),
          ...list.filter((a) => a.category !== "desktop"),
        ]
      : list;

  return (
    <div className="container mx-auto max-w-5xl px-4 py-10">
      <header className="text-center">
        <h1 className="text-3xl font-bold tracking-tight">{t("help_title")}</h1>
        <p className="mx-auto mt-2 max-w-2xl text-muted-foreground">{t("help_subtitle")}</p>
        <div className="relative mx-auto mt-6 max-w-xl">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("help_search_placeholder")}
            aria-label={t("help_search_label")}
            className="h-11 ps-9"
          />
        </div>
      </header>

      {search.source === "desktop" && (
        <p
          role="status"
          className="mx-auto mt-6 max-w-2xl rounded-lg border border-info/40 bg-info/10 p-3 text-center text-sm"
        >
          {fmt(t("help_desktop_banner"), { version: search.version ?? "" })}
        </p>
      )}

      <div
        className="mt-8 flex flex-wrap justify-center gap-2"
        role="group"
        aria-label={t("admin_help_audience")}
      >
        {FILTERS.map((a) => {
          const active = (search.audience ?? "all") === a;
          return (
            <Link
              key={a}
              to="/aide"
              search={(prev) => ({ ...prev, audience: a === "all" ? undefined : a })}
              aria-current={active ? "true" : undefined}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm transition",
                active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-secondary",
              )}
            >
              {t(`help_audience_${a}`)}
            </Link>
          );
        })}
      </div>

      <section className="mt-8" aria-live="polite">
        {articles.isLoading ? (
          <LoadingState rows={4} />
        ) : articles.isError ? (
          <ErrorState onRetry={() => articles.refetch()} />
        ) : ordered.length === 0 ? (
          <EmptyState icon={BookOpen} title={search.q ? t("help_search_empty") : t("help_empty")} />
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {ordered.map((a) => (
              <li key={a.id}>
                <ArticleCard article={a} lang={lang} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-12 grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <PlayCircle className="h-6 w-6 text-primary" aria-hidden="true" />
          <h2 className="mt-3 font-semibold">{t("help_tours_section_title")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("help_tours_section_body")}</p>
        </Card>
        <Link to="/aide/nouveautes" className="block">
          <Card className="h-full p-5 transition hover:border-primary">
            <Sparkles className="h-6 w-6 text-primary" aria-hidden="true" />
            <h2 className="mt-3 font-semibold">{t("help_whats_new_title")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("help_whats_new_subtitle")}</p>
          </Card>
        </Link>
        <Card className="space-y-2 p-5">
          <LifeBuoy className="h-6 w-6 text-primary" aria-hidden="true" />
          <Link to="/faq" className="block font-semibold hover:underline">
            {t("help_faq")}
          </Link>
          <Link to="/contact" className="block font-semibold hover:underline">
            {t("help_support")}
          </Link>
        </Card>
      </section>
    </div>
  );
}

function ArticleCard({
  article,
  lang,
}: {
  article: HelpArticleSummary;
  lang: ReturnType<typeof useI18n>["lang"];
}) {
  const { t } = useI18n();
  const summary = localizedField(article, "summary", lang);
  return (
    <Link to="/aide/$slug" params={{ slug: article.slug }} className="block h-full">
      <Card className="h-full p-5 transition hover:border-primary">
        <div className="flex flex-wrap items-center gap-2">
          {article.category === "desktop" ? (
            <Badge variant="secondary" className="gap-1">
              <MonitorDown className="h-3 w-3" aria-hidden="true" /> {t("help_category_desktop")}
            </Badge>
          ) : (
            <Badge variant="outline">{t(`help_audience_${article.audience}`)}</Badge>
          )}
        </div>
        <h2 className="mt-3 font-semibold leading-snug">
          {localizedField(article, "title", lang)}
        </h2>
        {summary && <p className="mt-1 text-sm text-muted-foreground">{summary}</p>}
      </Card>
    </Link>
  );
}

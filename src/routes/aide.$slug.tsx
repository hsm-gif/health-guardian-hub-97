import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { ErrorState } from "@/components/common/PageStates";
import { Card } from "@/components/ui/card";
import { getHelpArticle } from "@/lib/help.functions";
import { localizedField } from "@/lib/help";
import { fmt, useI18n } from "@/lib/i18n";
import { breadcrumbJsonLd, jsonLdScript, SITE_BASE_URL } from "@/lib/seo-jsonld";

export const Route = createFileRoute("/aide/$slug")({
  loader: async ({ params }) => {
    const res = await getHelpArticle({ data: { slug: params.slug } });
    if (!res.article) throw notFound();
    return res;
  },
  head: ({ params, loaderData }) => {
    const a = loaderData?.article;
    if (!a) return {};
    const url = `${SITE_BASE_URL}/aide/${params.slug}`;
    return {
      meta: [
        { title: `${a.title_fr} — Aide MediLink` },
        { name: "description", content: a.summary_fr ?? a.title_fr },
        { property: "og:title", content: a.title_fr },
        { property: "og:description", content: a.summary_fr ?? a.title_fr },
        { property: "og:type", content: "article" },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        jsonLdScript(
          breadcrumbJsonLd([
            { name: "Accueil", url: "/" },
            { name: "Aide", url: "/aide" },
            { name: a.title_fr, url: `/aide/${params.slug}` },
          ]),
        ),
      ],
    };
  },
  component: withPublicLayout(HelpArticlePage),
  notFoundComponent: withPublicLayout(HelpArticleNotFound),
  errorComponent: withPublicLayout(HelpArticleError),
});

/** Database unreachable: a readable page instead of a bare 500. */
function HelpArticleError() {
  const { t } = useI18n();
  return (
    <div className="container mx-auto max-w-2xl px-4 py-20">
      <ErrorState />
      <p className="mt-6 text-center">
        <Link to="/aide" className="text-primary underline">
          {t("help_back")}
        </Link>
      </p>
    </div>
  );
}

function HelpArticleNotFound() {
  const { t } = useI18n();
  return (
    <div className="container mx-auto max-w-2xl px-4 py-20 text-center">
      <h1 className="text-2xl font-bold">{t("help_not_found")}</h1>
      <Link to="/aide" className="mt-6 inline-block text-primary underline">
        {t("help_back")}
      </Link>
    </div>
  );
}

function HelpArticlePage() {
  const { t, lang } = useI18n();
  const { article, related } = Route.useLoaderData();
  if (!article) return null;
  const updated = new Intl.DateTimeFormat(lang === "ar" ? "ar-DZ" : "fr-DZ", {
    dateStyle: "long",
  }).format(new Date(article.updated_at));

  return (
    <div className="container mx-auto max-w-3xl px-4 py-10">
      <Link
        to="/aide"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" /> {t("help_back")}
      </Link>
      <article className="mt-6">
        <h1 className="text-3xl font-bold tracking-tight">
          {localizedField(article, "title", lang)}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {fmt(t("help_updated"), { date: updated })}
        </p>
        <div
          className="prose prose-slate mt-6 max-w-none dark:prose-invert"
          // Sanitized on the server (getHelpArticle) with the blog allow-list.
          dangerouslySetInnerHTML={{ __html: localizedField(article, "body", lang) }}
        />
      </article>

      {related.length > 0 && (
        <section className="mt-12 border-t pt-8">
          <h2 className="text-lg font-semibold">{t("help_related")}</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {related.map((r) => (
              <li key={r.id}>
                <Link to="/aide/$slug" params={{ slug: r.slug }} className="block h-full">
                  <Card className="h-full p-4 transition hover:border-primary">
                    <p className="font-medium">{localizedField(r, "title", lang)}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {localizedField(r, "summary", lang)}
                    </p>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

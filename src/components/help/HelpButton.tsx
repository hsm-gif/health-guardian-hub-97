import { useEffect, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BookOpen, CircleHelp, LifeBuoy, PlayCircle, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useHelp } from "@/components/help/HelpProvider";
import { getContextHelp, listHelpArticles } from "@/lib/help.functions";
import { localizedField } from "@/lib/help";
import { useI18n } from "@/lib/i18n";

/** "?" button of the workspace top bar: help for the current page and its guided tour. */
export function HelpButton() {
  const { t, dir } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" className="px-2" aria-label={t("help_open")}>
          <CircleHelp className="h-5 w-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side={dir === "rtl" ? "left" : "right"}
        className="flex w-full flex-col gap-0 p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b p-4 text-start">
          <SheetTitle>{t("help_panel_title")}</SheetTitle>
        </SheetHeader>
        {open && <HelpPanel onNavigate={() => setOpen(false)} />}
      </SheetContent>
    </Sheet>
  );
}

function HelpPanel({ onNavigate }: { onNavigate: () => void }) {
  const { t, lang } = useI18n();
  const { pathname } = useLocation();
  const { pageTour, startTour } = useHelp();
  const contextFn = useServerFn(getContextHelp);
  const searchFn = useServerFn(listHelpArticles);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query.trim()), 300);
    return () => window.clearTimeout(id);
  }, [query]);

  const context = useQuery({
    queryKey: ["help-context", pathname],
    queryFn: () => contextFn({ data: { pathname } }),
    staleTime: 5 * 60 * 1000,
  });
  const search = useQuery({
    queryKey: ["help-search", debounced],
    queryFn: () => searchFn({ data: { q: debounced } }),
    enabled: debounced.length >= 2,
  });

  const article = context.data?.article ?? null;

  return (
    <div className="flex-1 space-y-4 overflow-y-auto p-4">
      {pageTour && (
        <Card className="flex items-center gap-3 p-3">
          <PlayCircle className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t("help_tour_card_title")}</p>
            <p className="text-xs text-muted-foreground">{t("help_tour_card_body")}</p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              onNavigate();
              // Let the sheet close before measuring the page.
              window.setTimeout(() => startTour(pageTour), 300);
            }}
          >
            {t("help_tour_start")}
          </Button>
        </Card>
      )}

      {context.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : article ? (
        <article className="space-y-2">
          <h3 className="text-base font-semibold">{localizedField(article, "title", lang)}</h3>
          <div
            className="prose prose-sm max-w-none dark:prose-invert"
            // Sanitized on the server (getContextHelp) with the blog allow-list.
            dangerouslySetInnerHTML={{ __html: localizedField(article, "body", lang) }}
          />
          <Button asChild variant="link" className="h-auto px-0">
            <Link to="/aide/$slug" params={{ slug: article.slug }} onClick={onNavigate}>
              {t("help_open_article")}
            </Link>
          </Button>
        </article>
      ) : (
        <p className="text-sm text-muted-foreground">{t("help_no_context")}</p>
      )}

      <div className="space-y-2 border-t pt-4">
        <label htmlFor="help-panel-search" className="text-sm font-medium">
          {t("help_search_label")}
        </label>
        <Input
          id="help-panel-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("help_search_placeholder")}
        />
        {debounced.length >= 2 && (
          <ul className="space-y-1">
            {search.data?.articles.length === 0 && (
              <li className="text-sm text-muted-foreground">{t("help_search_empty")}</li>
            )}
            {search.data?.articles.map((a) => (
              <li key={a.id}>
                <Link
                  to="/aide/$slug"
                  params={{ slug: a.slug }}
                  onClick={onNavigate}
                  className="block rounded-md px-2 py-1.5 text-sm hover:bg-secondary"
                >
                  {localizedField(a, "title", lang)}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <nav className="grid gap-1 border-t pt-4 text-sm" aria-label={t("help_open_center")}>
        <Link
          to="/aide"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" /> {t("help_open_center")}
        </Link>
        <Link
          to="/aide/nouveautes"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" /> {t("help_whats_new_title")}
        </Link>
        <Link
          to="/support"
          onClick={onNavigate}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary"
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" /> {t("help_support")}
        </Link>
      </nav>
    </div>
  );
}

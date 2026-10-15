import { useState, type ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Wordmark } from "@/components/brand/Logo";
import { MuqarnasDivider, ZelligeBackground } from "@/components/brand/andalus";
import { LanguageMenu, SkipToContent, ThemeToggle } from "@/components/layout/HeaderControls";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";
import { getRoleHome, matchesPath } from "@/lib/navigation";
import { cn } from "@/lib/utils";

function usePublicLinks() {
  const { t } = useI18n();
  return [
    { to: "/", label: t("landing_nav_home") },
    { to: "/medecins", label: t("dir_title") },
    { to: "/comment-ca-marche", label: t("how_title") },
    { to: "/about", label: t("landing_nav_about") },
    { to: "/pricing", label: t("landing_nav_pricing") },
    { to: "/blog", label: t("landing_nav_blog") },
    { to: "/faq", label: t("landing_nav_faq") },
    { to: "/contact", label: t("landing_nav_contact") },
  ];
}

/** Shared header for every public (marketing / directory) page. */
export function PublicHeader() {
  const { user, roles } = useAuth();
  const { t, dir } = useI18n();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const links = usePublicLinks();
  const cta = user
    ? { to: getRoleHome(roles), label: t("landing_nav_dashboard") }
    : { to: "/login", label: t("landing_nav_login") };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/80 backdrop-blur no-print">
      <SkipToContent />
      <div className="container mx-auto flex h-16 items-center justify-between gap-3 px-4">
        <Link to="/" className="flex items-center" aria-label="MediLink">
          <Wordmark />
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => {
            const active = matchesPath(pathname, l.to);
            return (
              <Link
                key={l.to}
                to={l.to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-2 text-sm font-medium transition",
                  active
                    ? "text-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1">
          <LanguageMenu />
          <ThemeToggle />
          <Button asChild className="hidden shadow-sm sm:inline-flex">
            <Link to={cta.to}>
              {cta.label}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden"
                aria-label={t("common_menu")}
              >
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side={dir === "rtl" ? "right" : "left"}
              className="w-[85vw] max-w-sm bg-background p-0 [&>button]:hidden"
            >
              <div className="flex items-center justify-between border-b border-border p-4">
                <SheetTitle asChild>
                  <Link to="/" onClick={() => setOpen(false)}>
                    <Wordmark size="sm" />
                  </Link>
                </SheetTitle>
                <SheetClose asChild>
                  <Button variant="ghost" size="icon" aria-label={t("common_close")}>
                    <X className="h-5 w-5" />
                  </Button>
                </SheetClose>
              </div>
              <nav className="flex flex-col p-3">
                {links.map((l) => (
                  <SheetClose asChild key={l.to}>
                    <Link
                      to={l.to}
                      className="rounded-md px-3 py-3 text-base font-medium text-foreground hover:bg-secondary"
                    >
                      {l.label}
                    </Link>
                  </SheetClose>
                ))}
                <SheetClose asChild>
                  <Link
                    to={cta.to}
                    className="mt-3 inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-3 text-base font-semibold text-primary-foreground"
                  >
                    {cta.label}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </SheetClose>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

function FooterCol({ title, links }: { title: string; links: { to: string; label: string }[] }) {
  return (
    <div>
      <p className="text-sm font-semibold">{title}</p>
      <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="hover:text-foreground">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PublicFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-border bg-background no-print">
      <MuqarnasDivider className="-mt-px" />
      <div className="container mx-auto grid gap-8 px-4 py-12 md:grid-cols-4">
        <div>
          <Wordmark size="sm" />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">{t("footer_tagline")}</p>
        </div>
        <FooterCol
          title={t("landing_footer_col_product")}
          links={[
            { to: "/medecins", label: t("dir_title") },
            { to: "/comment-ca-marche", label: t("how_title") },
            { to: "/pricing", label: t("landing_nav_pricing") },
            { to: "/demo", label: t("landing_footer_link_demo") },
            { to: "/blog", label: t("landing_nav_blog") },
            { to: "/compare", label: t("nav_compare") },
          ]}
        />
        <FooterCol
          title={t("landing_footer_col_company")}
          links={[
            { to: "/about", label: t("landing_nav_about") },
            { to: "/contact", label: t("landing_nav_contact") },
            { to: "/press", label: t("landing_footer_link_press") },
            { to: "/faq", label: t("landing_nav_faq") },
            { to: "/aide", label: t("landing_footer_link_help") },
          ]}
        />
        <FooterCol
          title={t("landing_footer_col_legal")}
          links={[
            { to: "/legal/privacy", label: t("landing_footer_link_privacy") },
            { to: "/legal/terms", label: t("landing_footer_link_terms") },
          ]}
        />
      </div>
      <div className="border-t border-border">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground md:flex-row">
          <p>
            © {new Date().getFullYear()} MediLink. {t("footer_rights")}
          </p>
          <p>{t("landing_footer_made_with")}</p>
        </div>
      </div>
    </footer>
  );
}

/** Header + main + footer for public pages that don't already render their own chrome. */
export function PublicLayout({
  children,
  className,
  footer = true,
}: {
  children: ReactNode;
  className?: string;
  footer?: boolean;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <PublicHeader />
      <main id="main-content" tabIndex={-1} className={cn("flex-1", className)}>
        {children}
      </main>
      {footer && <PublicFooter />}
    </div>
  );
}

/** Minimal chrome for sign-in / sign-up flows: logo, language, theme — no app navigation. */
export function AuthHeader() {
  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/80 backdrop-blur no-print">
        <SkipToContent />
        <div className="container mx-auto flex h-14 items-center justify-between gap-3 px-4">
          <Link to="/">
            <Wordmark size="sm" />
          </Link>
          <div className="flex items-center gap-1">
            <LanguageMenu />
            <ThemeToggle />
          </div>
        </div>
      </header>
      {/* Brand band above the form, never behind it (design rule, É8). */}
      <div
        aria-hidden="true"
        className="relative h-10 overflow-hidden border-b border-border/70 no-print"
      >
        <ZelligeBackground opacity={0.07} size={40} />
      </div>
    </>
  );
}

/** Wraps a public route component with the shared header and footer. */
export function withPublicLayout<P extends object>(
  Component: (props: P) => ReactNode,
  options: { footer?: boolean } = {},
) {
  function WithPublicLayout(props: P) {
    return (
      <PublicLayout footer={options.footer}>
        <Component {...props} />
      </PublicLayout>
    );
  }
  WithPublicLayout.displayName = `withPublicLayout(${Component.name || "Page"})`;
  return WithPublicLayout;
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Calendar,
  Stethoscope,
  Video,
  FileCheck2,
  FlaskConical,
  Package,
  Store,
  BrainCircuit,
  ArrowRight,
  ShieldCheck,
  Lock,
  Clock,
  HeartPulse,
  Menu,
  X,
  Sparkles,
  Globe,
  Check,
} from "lucide-react";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getPublicStats } from "@/lib/public-stats.functions";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth";
import { useI18n, LANGS, type Lang } from "@/lib/i18n";
import { Wordmark } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "MediLink — La santé connectée, moderne et sécurisée" },
      {
        name: "description",
        content:
          "Rendez-vous, téléconsultation, dossier patient, laboratoire et pharmacie dans une plateforme unifiée, moderne et sécurisée.",
      },
      { property: "og:title", content: "MediLink — Plateforme de santé moderne" },
      { property: "og:description", content: "La santé connectée, simple et sécurisée." },
    ],
  }),
});

function Index() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <LandingNav />
      <main>
        <Hero />
        <BentoFeatures />
        <StatsStrip />
        <FinalCTA />
      </main>
      <LandingFooter />
    </div>
  );
}

/* ================= LANGUAGE SWITCHER ================= */
function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon" : "sm"}
          className="gap-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          aria-label={t("language")}
        >
          <Globe className="h-4 w-4" />
          {!compact && (
            <span className="font-medium uppercase tracking-wide text-xs">{current.flag}</span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[10rem]">
        {LANGS.map((l) => (
          <DropdownMenuItem
            key={l.code}
            onClick={() => setLang(l.code as Lang)}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex items-center gap-2">
              <span className="inline-flex h-5 w-7 items-center justify-center rounded border border-border bg-secondary text-[10px] font-semibold uppercase">
                {l.flag}
              </span>
              <span>{l.label}</span>
            </span>
            {lang === l.code && <Check className="h-4 w-4 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ========================= NAV ========================= */
function LandingNav() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  const navLinks = [
    { to: "/", label: t("landing_nav_home") },
    { to: "/about", label: t("landing_nav_about") },
    { to: "/pricing", label: t("landing_nav_pricing") },
    { to: "/blog", label: t("landing_nav_blog") },
    { to: "/faq", label: t("landing_nav_faq") },
    { to: "/contact", label: t("landing_nav_contact") },
  ] as const;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/80 backdrop-blur no-print">
      <div className="container mx-auto flex h-16 items-center justify-between gap-3 px-4">
        <Link to="/" className="flex items-center">
          <Wordmark />
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <Button asChild className="hidden shadow-sm sm:inline-flex">
            <Link to={user ? "/dashboard" : "/login"}>
              {user ? t("landing_nav_dashboard") : t("landing_nav_login")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label={t("common_menu")}>
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[85vw] max-w-sm bg-background p-0">
              <div className="flex items-center justify-between border-b border-border p-4">
                <Link to="/" onClick={() => setOpen(false)}>
                  <Wordmark size="sm" />
                </Link>
                <SheetClose asChild>
                  <Button variant="ghost" size="icon" aria-label={t("common_close")}>
                    <X className="h-5 w-5" />
                  </Button>
                </SheetClose>
              </div>

              <nav className="flex flex-col p-3">
                {navLinks.map((l) => (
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
                    to={user ? "/dashboard" : "/login"}
                    className="mt-3 inline-flex items-center justify-center gap-2 rounded-md bg-primary px-3 py-3 text-base font-semibold text-primary-foreground"
                  >
                    {user ? t("landing_nav_dashboard") : t("landing_nav_login")}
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

/* ========================= HERO ========================= */
function Hero() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 40% at 50% 0%, color-mix(in oklab, var(--primary) 12%, transparent), transparent 70%)",
        }}
      />
      <div className="container mx-auto px-4 pt-20 pb-10 md:pt-28 md:pb-14 text-center">
        <motion.span
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-xs"
        >
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          {t("landing_hero_eyebrow")}
        </motion.span>
        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.05 }}
          className="mx-auto mt-6 max-w-4xl text-balance text-5xl font-semibold leading-[1.05] tracking-tight md:text-7xl"
        >
          {t("landing_hero_title_a")}{" "}
          <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            {t("landing_hero_title_rigor")}
          </span>{" "}
          {t("landing_hero_title_b")} {t("landing_hero_title_c")}
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="mx-auto mt-6 max-w-2xl text-pretty text-lg leading-relaxed text-muted-foreground"
        >
          {t("landing_hero_subtitle")}
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
        >
          <Button asChild size="lg" className="shadow-md">
            <Link to={user ? "/dashboard" : "/signup"}>
              {t("landing_hero_cta_patient")}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link to="/signup">{t("landing_hero_cta_pro")}</Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link to="/demo">{t("landing_hero_cta_demo")} <ArrowRight className="h-4 w-4" /></Link>
          </Button>

        </motion.div>
        <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <li className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-success" /> {t("landing_trust_gdpr")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Lock className="h-4 w-4 text-success" /> {t("landing_trust_e2e")}
          </li>
          <li className="inline-flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-success" /> {t("landing_trust_247")}
          </li>
        </ul>
      </div>
    </section>
  );
}

/* ==================== BENTO FEATURES ==================== */
function BentoTile({
  className,
  children,
  interactive = true,
}: {
  className?: string;
  children: React.ReactNode;
  interactive?: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45 }}
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-sm",
        interactive && "transition hover:-translate-y-0.5 hover:shadow-md hover:border-primary/30",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}

function BentoFeatures() {
  const { t } = useI18n();
  return (
    <section className="container mx-auto px-4 py-16 md:py-24">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          {t("landing_features_eyebrow")}
        </p>
        <h2 className="mt-3 text-4xl font-semibold tracking-tight md:text-5xl">
          {t("landing_features_title")}
        </h2>
        <p className="mt-4 text-lg text-muted-foreground">{t("landing_features_subtitle")}</p>
      </div>

      <div className="mx-auto mt-14 grid max-w-6xl grid-cols-1 gap-4 md:grid-cols-4 md:grid-rows-[repeat(4,minmax(0,140px))]">
        {/* Hero tile — 2x2 */}
        <BentoTile className="md:col-span-2 md:row-span-2 flex flex-col justify-between overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{ background: "var(--gradient-primary)" }}
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-primary/10 to-primary/40" />
          <div className="relative">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-xs font-medium text-white backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" /> {t("landing_bento_product_tag")}
            </span>
            <h3 className="mt-4 max-w-md text-3xl font-semibold leading-tight text-white">
              {t("landing_feature_emr_t")}
            </h3>
            <p className="mt-2 max-w-md text-sm text-white/90">{t("landing_feature_emr_d")}</p>
          </div>
          <div className="relative mt-6 flex items-center gap-3 text-sm font-medium text-white">
            <Link to="/pricing" className="inline-flex items-center gap-1 rounded-md bg-white/15 px-3 py-1.5 backdrop-blur hover:bg-white/25">
              {t("landing_bento_discover")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

        </BentoTile>

        {/* Stat tile */}
        <BentoTile className="md:col-span-2 md:row-span-1 flex items-center gap-4">
          <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
            <HeartPulse className="h-7 w-7" />
          </div>
          <div className="min-w-0">
            <p className="text-3xl font-semibold tracking-tight">99,9%</p>
            <p className="text-sm text-muted-foreground">{t("landing_stat_uptime")}</p>
          </div>
        </BentoTile>

        {/* Feature tiles row */}
        <FeatureTile icon={Calendar} title={t("landing_feature_appt_t")} desc={t("landing_feature_appt_d")} />
        <FeatureTile icon={Video} title={t("landing_feature_tele_t")} desc={t("landing_feature_tele_d")} />

        {/* Bottom row */}
        <FeatureTile icon={Stethoscope} title={t("landing_feature_rx_t")} desc={t("landing_feature_rx_d")} />
        <FeatureTile icon={FlaskConical} title={t("landing_feature_lab_t")} desc={t("landing_feature_lab_d")} />
        <FeatureTile icon={Package} title={t("landing_feature_pharma_t")} desc={t("landing_feature_pharma_d")} />
        <FeatureTile icon={Store} title={t("landing_feature_store_t")} desc={t("landing_feature_store_d")} />

        {/* Full-width AI tile */}
        <BentoTile className="md:col-span-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-4">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-accent/20 text-primary">
              <BrainCircuit className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-xl font-semibold">{t("landing_feature_ai_t")}</h3>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                {t("landing_feature_ai_d")}
              </p>
            </div>
          </div>
          <Button asChild variant="outline">
            <Link to="/demo">
              {t("landing_bento_see_demo")} <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </BentoTile>

      </div>
    </section>
  );
}

function FeatureTile({
  icon: Icon,
  title,
  desc,
}: {
  icon: typeof Calendar;
  title: string;
  desc: string;
}) {
  return (
    <BentoTile className="md:col-span-1 md:row-span-1 flex flex-col justify-between">
      <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{desc}</p>
      </div>
    </BentoTile>
  );
}

/* ==================== STATS ==================== */
function StatsStrip() {
  const { t } = useI18n();
  const fetchStats = useServerFn(getPublicStats);
  const { data } = useQuery({
    queryKey: ["public-stats"],
    queryFn: () => fetchStats(),
    staleTime: 60_000,
  });
  const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
  const stats = [
    { k: data ? fmt(data.patients) : "—", v: t("landing_stat_patients") },
    { k: data ? fmt(data.doctors) : "—", v: t("landing_stat_doctors") },
    { k: data ? fmt(data.clinics) : "—", v: t("landing_stat_clinics") },
    { k: data ? `${data.uptime.toFixed(1).replace(".", ",")} %` : "—", v: t("landing_stat_uptime") },
  ];
  return (
    <section className="border-y border-border bg-card">
      <div className="container mx-auto grid grid-cols-2 gap-8 px-4 py-12 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.v} className="text-center">
            <p className="text-3xl font-semibold tracking-tight md:text-4xl">{s.k}</p>
            <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{s.v}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ==================== FINAL CTA ==================== */
function FinalCTA() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <section className="container mx-auto px-4 py-20">
      <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-10 text-center shadow-sm md:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{ background: "var(--gradient-primary)" }}
        />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl text-3xl font-semibold text-white md:text-5xl">
            {t("landing_final_cta_title")}
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-white/85">
            {t("landing_final_cta_sub")}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Button asChild size="lg" variant="secondary">
              <Link to={user ? "/dashboard" : "/signup"}>
                {t("landing_final_cta_signup")} <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="border-white/40 bg-white/10 text-white hover:bg-white/20">
              <Link to="/contact">{t("landing_final_cta_contact")}</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}


/* ==================== FOOTER ==================== */
function LandingFooter() {
  const { t } = useI18n();
  return (
    <footer className="border-t border-border bg-background">
      <div className="container mx-auto grid gap-8 px-4 py-12 md:grid-cols-4">
        <div>
          <Wordmark size="sm" />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            {t("landing_hero_subtitle")}
          </p>
        </div>
        <FooterCol title={t("landing_footer_col_product")} links={[
          { to: "/pricing", label: t("landing_nav_pricing") },
          { to: "/demo", label: t("landing_footer_link_demo") },
          { to: "/blog", label: t("landing_nav_blog") },
        ]} />
        <FooterCol title={t("landing_footer_col_company")} links={[
          { to: "/about", label: t("landing_nav_about") },
          { to: "/contact", label: t("landing_nav_contact") },
          { to: "/press", label: t("landing_footer_link_press") },
        ]} />
        <FooterCol title={t("landing_footer_col_legal")} links={[
          { to: "/legal/privacy", label: t("landing_footer_link_privacy") },
          { to: "/legal/terms", label: t("landing_footer_link_terms") },
        ]} />
      </div>
      <div className="border-t border-border">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground md:flex-row">
          <p>© {new Date().getFullYear()} MediLink.</p>
          <p>{t("landing_footer_made_with")}</p>
        </div>
      </div>

    </footer>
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

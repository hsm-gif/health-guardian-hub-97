import { createFileRoute, Link } from "@tanstack/react-router";
import { motion } from "framer-motion";
import {
  Calendar,
  Stethoscope,
  Video,
  FileCheck2,
  FlaskConical,
  Package,
  Truck,
  Store,
  BrainCircuit,
  ArrowRight,
  ShieldCheck,
  Lock,
  Clock,
  HeartPulse,
  Building2,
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
import { PlatformLogo, BrandWordmark } from "@/components/andalusia/PlatformLogo";
import { ZelligePattern } from "@/components/andalusia/ZelligePattern";
import { MoorishArch } from "@/components/andalusia/MoorishArch";
import { ArchMedicalMarquee } from "@/components/andalusia/ArchMedicalMarquee";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "MediLink — La santé connectée, l'héritage andalou" },
      {
        name: "description",
        content:
          "MediLink réunit rendez-vous, téléconsultation, dossier patient, laboratoire et pharmacie dans une plateforme unique — la rigueur de l'OMS, l'âme d'al-Andalus.",
      },
      { property: "og:title", content: "MediLink — Plateforme de santé" },
      { property: "og:description", content: "La santé connectée, fondée sur la confiance." },
    ],
  }),
});

function Index() {
  return (
    <div className="min-h-screen bg-[var(--ivory)] text-foreground">
      <LandingNav />
      <main>
        <Hero />
        <TrustStrip />
        <Features />
        <Audiences />
        <Process />
        <FinalCTA />
      </main>
      <LandingFooter />
    </div>
  );
}

/* ====================== LANGUAGE SWITCHER ===================== */
function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon" : "sm"}
          className="gap-2 text-[color:var(--lapis-ink)]/80 hover:bg-[color:var(--brass)]/10 hover:text-[color:var(--lapis-ink)]"
          aria-label={t("language")}
        >
          <Globe className="h-4 w-4" />
          {!compact && (
            <span className="font-medium uppercase tracking-wide text-xs">
              {current.flag}
            </span>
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
              <span className="inline-flex h-5 w-7 items-center justify-center rounded border border-[color:var(--brass)]/30 bg-[color:var(--brass)]/10 text-[10px] font-semibold uppercase">
                {l.flag}
              </span>
              <span>{l.label}</span>
            </span>
            {lang === l.code && <Check className="h-4 w-4 text-[color:var(--brass-ink)]" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ============================ NAV ============================ */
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
    <header className="sticky top-0 z-40 w-full border-b border-[color:var(--brass)]/20 bg-[var(--ivory)]/85 backdrop-blur supports-[backdrop-filter]:bg-[var(--ivory)]/70 no-print">
      <div className="container mx-auto flex h-16 items-center justify-between gap-3 px-4">
        <Link to="/" className="flex items-center">
          <BrandWordmark />
        </Link>

        <nav className="hidden items-center gap-1 md:flex">
          {navLinks.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-md px-3 py-2 text-sm font-medium text-[color:var(--lapis-ink)]/80 transition hover:bg-[color:var(--brass)]/10 hover:text-[color:var(--lapis-ink)]"
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <LanguageSwitcher />
          <Button
            asChild
            className="hidden bg-[color:var(--brass)] text-[color:var(--lapis-ink)] shadow-sm hover:bg-[color:var(--brass-ink)] hover:text-white sm:inline-flex"
          >
            <Link to={user ? "/dashboard" : "/login"}>
              {user ? t("landing_nav_dashboard") : t("landing_nav_login")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="md:hidden" aria-label="Menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[85vw] max-w-sm bg-[var(--ivory)] p-0">
              <div className="flex items-center justify-between border-b border-[color:var(--brass)]/20 p-4">
                <Link to="/" onClick={() => setOpen(false)}>
                  <BrandWordmark size="sm" />
                </Link>
                <SheetClose asChild>
                  <Button variant="ghost" size="icon" aria-label="Fermer">
                    <X className="h-5 w-5" />
                  </Button>
                </SheetClose>
              </div>
              <nav className="flex flex-col p-3">
                {navLinks.map((l) => (
                  <SheetClose asChild key={l.to}>
                    <Link
                      to={l.to}
                      className="rounded-md px-3 py-3 text-base font-medium text-[color:var(--lapis-ink)] hover:bg-[color:var(--brass)]/10"
                    >
                      {l.label}
                    </Link>
                  </SheetClose>
                ))}
                <SheetClose asChild>
                  <Link
                    to={user ? "/dashboard" : "/login"}
                    className="mt-3 inline-flex items-center justify-center gap-2 rounded-md bg-[color:var(--brass)] px-3 py-3 text-base font-semibold text-[color:var(--lapis-ink)]"
                  >
                    {user ? t("landing_nav_dashboard") : t("landing_nav_login")}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" />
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

/* ============================ HERO ============================ */
function Hero() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <section className="relative overflow-hidden border-b border-[color:var(--brass)]/15">
      <div className="pointer-events-none absolute inset-0 -z-10 text-[color:var(--lapis)]">
        <ZelligePattern className="absolute inset-0" opacity={0.05} color="currentColor" size={72} />
      </div>
      <div
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(60% 50% at 80% 0%, color-mix(in oklab, var(--brass) 18%, transparent) 0%, transparent 65%)",
        }}
      />

      <div className="container mx-auto grid items-center gap-12 px-4 py-16 md:py-24 lg:grid-cols-2 lg:gap-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[color:var(--brass)]/40 bg-[color:var(--brass)]/10 px-3 py-1 text-xs font-medium uppercase tracking-wider text-[color:var(--brass-ink)]">
            <Sparkles className="h-3.5 w-3.5" />
            {t("landing_hero_eyebrow")}
          </span>
          <h1 className="font-kufic mt-5 text-balance text-4xl font-bold leading-[1.1] tracking-tight text-[color:var(--lapis-ink)] md:text-6xl">
            {t("landing_hero_title_a")}{" "}
            <span className="text-[color:var(--brass-ink)]">{t("landing_hero_title_rigor")}</span>{" "}
            {t("landing_hero_title_b")}
            <span className="italic">{t("landing_hero_title_soul")}</span>{" "}
            {t("landing_hero_title_c")}
          </h1>
          <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-[color:var(--lapis-ink)]/75">
            {t("landing_hero_subtitle")}
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button
              asChild
              size="lg"
              className="bg-[color:var(--brass)] text-[color:var(--lapis-ink)] shadow-md hover:bg-[color:var(--brass-ink)] hover:text-white"
            >
              <Link to={user ? "/dashboard" : "/signup"}>
                {t("landing_hero_cta_patient")}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-[color:var(--lapis)] text-[color:var(--lapis-ink)] hover:bg-[color:var(--lapis)] hover:text-white"
            >
              <Link to="/signup">{t("landing_hero_cta_pro")}</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="text-[color:var(--lapis-ink)] hover:bg-[color:var(--lapis)]/10">
              <Link to="/demo">Essayer la démo →</Link>
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-[color:var(--lapis-ink)]/70">
            <li className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[color:var(--emerald-deep)]" /> {t("landing_trust_gdpr")}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-[color:var(--emerald-deep)]" /> {t("landing_trust_e2e")}
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-[color:var(--emerald-deep)]" /> {t("landing_trust_247")}
            </li>
          </ul>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.15, ease: "easeOut" }}
          className="relative mx-auto w-full max-w-lg"
        >
          <MoorishArch
            variant="horseshoe"
            className="relative aspect-[4/5] bg-gradient-to-br from-[color:var(--lapis)] via-[color:var(--lapis-ink)] to-[color:var(--emerald-deep)] shadow-[0_25px_60px_-15px_rgba(20,30,90,0.35)] ring-2 ring-[color:var(--brass)]/40"
          >
            <ArchMedicalMarquee className="absolute inset-0" />
            <ZelligePattern
              className="absolute inset-0 text-[color:var(--brass)]"
              opacity={0.18}
              color="currentColor"
              size={56}
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[color:var(--lapis-ink)]/80 via-[color:var(--lapis-ink)]/45 to-[color:var(--lapis-ink)]/90 backdrop-blur-[1px]" />
            <div className="relative flex h-full flex-col items-center justify-center gap-4 p-8 text-center text-white">
              <PlatformLogo className="h-20 w-20 text-white" accent="var(--brass)" />
              <p className="font-kufic text-2xl leading-snug drop-shadow-lg">{t("landing_hero_quote")}</p>
              <p className="text-sm text-white/80">{t("landing_hero_quote_credit")}</p>
            </div>
          </MoorishArch>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-[color:var(--brass)]/40 bg-white px-5 py-3 shadow-lg"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[color:var(--emerald-deep)]/10 text-[color:var(--emerald-deep)]">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div className="text-left">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                {t("landing_hero_badge_online")}
              </p>
              <p className="text-sm font-semibold text-[color:var(--lapis-ink)]">
                {t("landing_hero_badge_doctors")}
              </p>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}

/* ======================== TRUST STRIP ======================== */
function TrustStrip() {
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
    <section className="border-b border-[color:var(--brass)]/15 bg-white">
      <div className="container mx-auto grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[color:var(--brass)]/20 bg-[color:var(--brass)]/10 px-0 my-12 md:grid-cols-4">
        {stats.map((s) => (
          <div key={s.v} className="bg-white px-6 py-6 text-center">
            <p className="font-kufic text-3xl font-bold text-[color:var(--lapis-ink)]">{s.k}</p>
            <p className="mt-1 text-xs uppercase tracking-wider text-muted-foreground">{s.v}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ========================= FEATURES ========================= */
function Features() {
  const { t } = useI18n();
  const FEATURES = [
    { icon: Calendar, title: t("landing_feature_appt_t"), desc: t("landing_feature_appt_d") },
    { icon: Video, title: t("landing_feature_tele_t"), desc: t("landing_feature_tele_d") },
    { icon: FileCheck2, title: t("landing_feature_emr_t"), desc: t("landing_feature_emr_d") },
    { icon: Stethoscope, title: t("landing_feature_rx_t"), desc: t("landing_feature_rx_d") },
    { icon: FlaskConical, title: t("landing_feature_lab_t"), desc: t("landing_feature_lab_d") },
    { icon: Package, title: t("landing_feature_pharma_t"), desc: t("landing_feature_pharma_d") },
    { icon: Truck, title: t("landing_feature_rfq_t"), desc: t("landing_feature_rfq_d") },
    { icon: Store, title: t("landing_feature_store_t"), desc: t("landing_feature_store_d") },
    { icon: BrainCircuit, title: t("landing_feature_ai_t"), desc: t("landing_feature_ai_d") },
  ];
  return (
    <section className="container mx-auto px-4 py-20">
      <SectionHeader
        eyebrow={t("landing_features_eyebrow")}
        title={t("landing_features_title")}
        subtitle={t("landing_features_subtitle")}
      />
      <div className="mx-auto mt-14 grid max-w-6xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f, i) => (
          <motion.article
            key={f.title}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-50px" }}
            transition={{ duration: 0.45, delay: (i % 3) * 0.06 }}
            className="group relative rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md border border-[color:var(--brass)]/20 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-[color:var(--brass)]/50 hover:shadow-lg"
          >
            <div className="mb-5 inline-flex h-14 w-14 items-center justify-center rounded-full bg-[color:var(--lapis)] text-[color:var(--brass)] shadow-inner ring-4 ring-[color:var(--brass)]/15">
              <f.icon className="h-6 w-6" />
            </div>
            <h3 className="font-kufic text-lg font-semibold text-[color:var(--lapis-ink)]">
              {f.title}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
          </motion.article>
        ))}
      </div>
    </section>
  );
}

/* ========================= AUDIENCES ========================= */
function Audiences() {
  const { t } = useI18n();
  const items = [
    { icon: HeartPulse, label: t("landing_aud_patients_t"), desc: t("landing_aud_patients_d"), to: "/signup" },
    { icon: Stethoscope, label: t("landing_aud_doctors_t"), desc: t("landing_aud_doctors_d"), to: "/signup" },
    { icon: Building2, label: t("landing_aud_clinics_t"), desc: t("landing_aud_clinics_d"), to: "/signup" },
    { icon: FlaskConical, label: t("landing_aud_labs_t"), desc: t("landing_aud_labs_d"), to: "/signup" },
  ];
  return (
    <section className="bg-[color:var(--lapis)]/[0.04] py-20">
      <div className="container mx-auto px-4">
        <SectionHeader eyebrow={t("landing_aud_eyebrow")} title={t("landing_aud_title")} />
        <div className="mx-auto mt-12 grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((it) => (
            <Link
              key={it.label}
              to={it.to}
              className="group block rounded-tl-3xl rounded-br-3xl rounded-tr-md rounded-bl-md border border-[color:var(--lapis)]/15 bg-white p-6 transition hover:border-[color:var(--brass)]/60 hover:shadow-md"
            >
              <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--emerald-deep)]/10 text-[color:var(--emerald-deep)]">
                <it.icon className="h-6 w-6" />
              </div>
              <h3 className="font-kufic text-lg font-semibold text-[color:var(--lapis-ink)]">
                {it.label}
              </h3>
              <p className="mt-1 text-sm text-muted-foreground">{it.desc}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brass-ink)] group-hover:gap-2 transition-all">
                {t("landing_aud_discover")} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* =========================== PROCESS ========================= */
function Process() {
  const { t } = useI18n();
  const steps = [
    { n: "01", t: t("landing_process_s1_t"), d: t("landing_process_s1_d") },
    { n: "02", t: t("landing_process_s2_t"), d: t("landing_process_s2_d") },
    { n: "03", t: t("landing_process_s3_t"), d: t("landing_process_s3_d") },
  ];
  return (
    <section className="container mx-auto px-4 py-20">
      <SectionHeader eyebrow={t("landing_process_eyebrow")} title={t("landing_process_title")} />
      <div className="mx-auto mt-14 grid max-w-5xl gap-8 md:grid-cols-3">
        {steps.map((s, i) => (
          <motion.div
            key={s.n}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: i * 0.1 }}
            className="text-center"
          >
            <div className="mx-auto flex h-24 w-24 items-end justify-center overflow-hidden rounded-t-[50%] rounded-b-md bg-gradient-to-b from-[color:var(--lapis)] to-[color:var(--lapis-ink)] pb-3 text-white shadow-lg ring-2 ring-[color:var(--brass)]/40">
              <span className="font-kufic text-2xl font-bold">{s.n}</span>
            </div>
            <h3 className="font-kufic mt-5 text-xl font-semibold text-[color:var(--lapis-ink)]">
              {s.t}
            </h3>
            <p className="mt-2 text-sm text-muted-foreground">{s.d}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/* ========================== FINAL CTA ======================== */
function FinalCTA() {
  const { user } = useAuth();
  const { t } = useI18n();
  return (
    <section className="relative overflow-hidden bg-[color:var(--lapis-ink)] py-20 text-white">
      <ZelligePattern
        className="absolute inset-0 text-[color:var(--brass)]"
        opacity={0.12}
        color="currentColor"
        size={64}
      />
      <div className="container relative mx-auto px-4 text-center">
        <h2 className="font-kufic mx-auto max-w-3xl text-balance text-3xl font-bold leading-tight md:text-5xl">
          {t("landing_cta_title")}
        </h2>
        <p className="mx-auto mt-5 max-w-2xl text-white/75">{t("landing_cta_subtitle")}</p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button
            asChild
            size="lg"
            className="bg-[color:var(--brass)] text-[color:var(--lapis-ink)] shadow hover:bg-white"
          >
            <Link to={user ? "/dashboard" : "/signup"}>
              {user ? t("landing_cta_primary_user") : t("landing_cta_primary_guest")}
              <ArrowRight className="h-4 w-4 rtl:rotate-180" />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="outline"
            className="border-white/30 bg-transparent text-white hover:bg-white/10"
          >
            <Link to="/contact">{t("landing_cta_secondary")}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/* =========================== FOOTER ========================== */
function LandingFooter() {
  const { t } = useI18n();
  const cols = [
    {
      h: t("landing_footer_col_platform"),
      links: [
        { to: "/about", l: t("landing_footer_link_about") },
        { to: "/pricing", l: t("landing_footer_link_pricing") },
        { to: "/blog", l: t("landing_footer_link_blog") },
        { to: "/faq", l: t("landing_footer_link_faq") },
      ],
    },
    {
      h: t("landing_footer_col_pro"),
      links: [
        { to: "/signup", l: t("landing_footer_link_become_doctor") },
        { to: "/signup", l: t("landing_footer_link_register_clinic") },
        { to: "/supplier-signup", l: t("landing_footer_link_become_supplier") },
        { to: "/press", l: t("landing_footer_link_press") },
      ],
    },
    {
      h: t("landing_footer_col_legal"),
      links: [
        { to: "/legal/privacy", l: t("landing_footer_link_privacy") },
        { to: "/legal/terms", l: t("landing_footer_link_terms") },
        { to: "/contact", l: t("landing_footer_link_contact") },
      ],
    },
  ];
  return (
    <footer className="relative overflow-hidden bg-[color:var(--emerald-deep)] text-white">
      <ZelligePattern
        className="absolute inset-0 text-[color:var(--brass)]"
        opacity={0.08}
        color="currentColor"
      />
      <div className="container relative mx-auto grid gap-10 px-4 py-14 md:grid-cols-4">
        <div>
          <Link to="/">
            <BrandWordmark invert />
          </Link>
          <p className="mt-4 max-w-xs text-sm text-white/75">{t("landing_footer_tagline")}</p>
          <div className="my-5 h-px w-24 bg-gradient-to-r from-[color:var(--brass)] to-transparent" />
          <p className="text-xs text-white/60">
            © {new Date().getFullYear()} MediLink. {t("landing_footer_rights")}
          </p>
        </div>
        {cols.map((c) => (
          <div key={c.h}>
            <h4 className="font-kufic mb-4 text-sm font-semibold uppercase tracking-wider text-[color:var(--brass)]">
              {c.h}
            </h4>
            <ul className="space-y-2.5">
              {c.links.map((l) => (
                <li key={l.l}>
                  <Link
                    to={l.to}
                    className="text-sm text-white/80 transition hover:text-[color:var(--brass)]"
                  >
                    {l.l}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}

/* =========================== SHARED ========================== */
function SectionHeader({
  eyebrow,
  title,
  subtitle,
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  className?: string;
}) {
  return (
    <div className={cn("mx-auto max-w-3xl text-center", className)}>
      {eyebrow && (
        <span className="inline-block text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--brass-ink)]">
          {eyebrow}
        </span>
      )}
      <h2 className="font-kufic mt-3 text-balance text-3xl font-bold tracking-tight text-[color:var(--lapis-ink)] md:text-4xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mx-auto mt-4 max-w-2xl text-pretty text-base text-muted-foreground">
          {subtitle}
        </p>
      )}
    </div>
  );
}

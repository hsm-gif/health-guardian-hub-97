import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Stethoscope,
  Calendar,
  Home,
  Ambulance,
  FlaskConical,
  Users,
  ShieldCheck,
  Clock,
  Lock,
  Phone,
  Apple,
  Play,
  ArrowRight,
  CheckCircle2,
  Heart,
  Activity,
  MessageCircle,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "MediLink — Plateforme de santé tout-en-un" },
      {
        name: "description",
        content:
          "MediLink réunit consultations, soins à domicile, transport médical et laboratoire dans une seule plateforme sécurisée pour patients et professionnels de santé.",
      },
    ],
  }),
});

const PLATFORM_NAME = "MediLink";

function Index() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main>
        <Hero user={user} />
        <Features />
        <DualValue />
        <PricingSnapshot />
        <SocialProof />
      </main>
      <SiteFooter />
    </div>
  );
}

/* ---------------------------- HERO ---------------------------- */
function Hero({ user }: { user: unknown }) {
  return (
    <section className="relative overflow-hidden border-b">
      <div
        className="absolute inset-0 -z-10 opacity-60"
        style={{
          background:
            "radial-gradient(60% 50% at 50% 0%, color-mix(in oklab, var(--primary) 18%, transparent) 0%, transparent 70%)",
        }}
      />
      <div className="container mx-auto px-4 py-16 md:py-24">
        <div className="mx-auto max-w-4xl text-center">
          <Badge variant="secondary" className="mb-5 inline-flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5 text-primary" />
            La santé connectée, simplifiée
          </Badge>
          <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight md:text-6xl">
            Toute votre santé,{" "}
            <span className="bg-gradient-to-r from-primary to-[oklch(0.65_0.15_180)] bg-clip-text text-transparent">
              réunie en un seul endroit
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg text-muted-foreground md:text-xl">
            {PLATFORM_NAME} connecte patients, médecins et laboratoires :
            réseau santé, prise de rendez-vous, soins à domicile, transport
            médical et gestion de laboratoire — sécurisé et accessible 24/7.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link to={user ? "/dashboard" : "/signup"}>
                Rejoindre comme patient
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
              <Link to="/signup">Devenir partenaire de santé</Link>
            </Button>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-success" /> Conforme HIPAA
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-success" /> Données chiffrées
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-success" /> Support 24/7
            </span>
          </div>
        </div>

        {/* Stats strip */}
        <div className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { k: "10k+", v: "Patients suivis" },
            { k: "500+", v: "Professionnels" },
            { k: "120+", v: "Laboratoires" },
            { k: "24/7", v: "Urgences & support" },
          ].map((s) => (
            <div
              key={s.v}
              className="rounded-xl border bg-card p-4 text-center shadow-sm"
            >
              <div className="text-2xl font-bold text-primary">{s.k}</div>
              <div className="mt-1 text-xs text-muted-foreground">{s.v}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------- FEATURES -------------------------- */
const FEATURES = [
  {
    icon: Users,
    title: "Réseau santé social",
    desc: "Un fil sécurisé pour les médecins et patients : conseils, vidéos éducatives et actualités santé vérifiées.",
  },
  {
    icon: Calendar,
    title: "Rendez-vous intelligents",
    desc: "Réservez consultations en cabinet et analyses de laboratoire en quelques secondes, avec rappels automatiques.",
  },
  {
    icon: Home,
    title: "Soins à domicile",
    desc: "Demandez un médecin chez vous à la demande, pour un suivi confortable et personnalisé.",
  },
  {
    icon: Ambulance,
    title: "Transport médical",
    desc: "Transport patient et urgences intégrés : du domicile à la clinique, en toute sécurité.",
  },
  {
    icon: FlaskConical,
    title: "Gestion de laboratoire",
    desc: "Catalogue d'analyses, tarification transparente, QR-codes d'échantillons et facturation automatisée.",
  },
  {
    icon: MessageCircle,
    title: "Messagerie sécurisée",
    desc: "Échangez avec votre équipe de soins via une messagerie chiffrée bout-en-bout.",
  },
];

function Features() {
  return (
    <section className="container mx-auto px-4 py-20">
      <SectionHeader
        eyebrow="Comment ça marche"
        title="Une plateforme, tous vos besoins de santé"
        subtitle="Cinq piliers conçus pour fluidifier le parcours patient et l'opération des cabinets médicaux."
      />
      <div className="mx-auto mt-12 grid max-w-6xl gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <article
            key={f.title}
            className="group rounded-2xl border bg-card p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary transition group-hover:scale-105">
              <f.icon className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold">{f.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {f.desc}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ------------------------ DUAL VALUE -------------------------- */
function DualValue() {
  return (
    <section className="border-y bg-muted/40">
      <div className="container mx-auto px-4 py-20">
        <SectionHeader
          eyebrow="Pour vous, pour eux"
          title="Pensé pour les patients et les professionnels"
        />
        <div className="mx-auto mt-12 grid max-w-6xl gap-6 lg:grid-cols-2">
          <ValueCard
            tone="primary"
            icon={Heart}
            title="Pour les patients"
            tagline="Plus simple. Plus rapide. Plus rassurant."
            items={[
              "Réservation en ligne 24/7 pour consultations et analyses",
              "Tarifs de laboratoire transparents avant réservation",
              "Soins à domicile et transport médical d'urgence",
              "Accès à votre dossier médical et ordonnances en un clic",
              "Communauté santé pour apprendre et poser vos questions",
            ]}
            cta={{ to: "/signup", label: "Créer mon compte patient" }}
          />
          <ValueCard
            tone="success"
            icon={Stethoscope}
            title="Pour les professionnels"
            tagline="Digitalisez votre pratique sans complexité."
            items={[
              "Agenda unifié, dossiers patients et ordonnances assistées par IA",
              "Module laboratoire complet : échantillons, QR-codes, étiquettes",
              "Facturation professionnelle et registre de paiements",
              "Engagement patient via le réseau social santé",
              "Tableaux de bord et statistiques en temps réel",
            ]}
            cta={{ to: "/signup", label: "Devenir partenaire" }}
          />
        </div>
      </div>
    </section>
  );
}

function ValueCard({
  tone,
  icon: Icon,
  title,
  tagline,
  items,
  cta,
}: {
  tone: "primary" | "success";
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  tagline: string;
  items: string[];
  cta: { to: string; label: string };
}) {
  const ring =
    tone === "primary"
      ? "ring-primary/20 bg-primary-soft text-primary"
      : "ring-success/20 bg-success/10 text-success";
  return (
    <div className="flex flex-col rounded-2xl border bg-card p-7 shadow-sm">
      <div className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl ring-4 ${ring}`}>
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="text-2xl font-semibold">{title}</h3>
      <p className="mt-1 text-sm text-muted-foreground">{tagline}</p>
      <ul className="mt-5 space-y-3">
        {items.map((it) => (
          <li key={it} className="flex items-start gap-3 text-sm">
            <CheckCircle2
              className={`mt-0.5 h-5 w-5 shrink-0 ${tone === "primary" ? "text-primary" : "text-success"}`}
            />
            <span className="text-foreground/90">{it}</span>
          </li>
        ))}
      </ul>
      <div className="mt-7">
        <Button asChild className="w-full sm:w-auto">
          <Link to={cta.to}>
            {cta.label}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

/* --------------------- PRICING SNAPSHOT ----------------------- */
const SAMPLE_TESTS = [
  { code: "NFS", name: "Numération formule sanguine", price: "1 200 DZD", time: "24h" },
  { code: "GLY", name: "Glycémie à jeun", price: "600 DZD", time: "2h" },
  { code: "TSH", name: "Bilan thyroïdien (TSH)", price: "1 800 DZD", time: "48h" },
  { code: "PCR", name: "Test PCR", price: "4 500 DZD", time: "24h" },
  { code: "CHO", name: "Bilan lipidique complet", price: "1 500 DZD", time: "24h" },
  { code: "URO", name: "Examen cytobactériologique", price: "1 100 DZD", time: "48h" },
];

function PricingSnapshot() {
  return (
    <section className="container mx-auto px-4 py-20">
      <SectionHeader
        eyebrow="Tarifs transparents"
        title="Voyez le prix avant de réserver"
        subtitle="Notre catalogue d'analyses est consultable publiquement, avec délais de rendu et conditions claires."
      />
      <div className="mx-auto mt-10 max-w-5xl overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="hidden grid-cols-12 gap-4 border-b bg-muted/50 px-6 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground md:grid">
          <div className="col-span-2">Code</div>
          <div className="col-span-6">Analyse</div>
          <div className="col-span-2">Délai</div>
          <div className="col-span-2 text-end">Prix</div>
        </div>
        <ul className="divide-y">
          {SAMPLE_TESTS.map((t) => (
            <li
              key={t.code}
              className="grid grid-cols-12 items-center gap-4 px-6 py-4 text-sm transition hover:bg-muted/40"
            >
              <div className="col-span-12 md:col-span-2">
                <Badge variant="outline" className="font-mono">{t.code}</Badge>
              </div>
              <div className="col-span-12 font-medium md:col-span-6">{t.name}</div>
              <div className="col-span-6 text-muted-foreground md:col-span-2">{t.time}</div>
              <div className="col-span-6 text-end font-semibold text-primary md:col-span-2">
                {t.price}
              </div>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-4 border-t bg-muted/30 px-6 py-4">
          <p className="text-sm text-muted-foreground">
            Tarifs indicatifs — votre laboratoire partenaire affiche ses prix
            définitifs.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link to="/signup">Voir le catalogue complet</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------ SOCIAL PROOF ------------------------ */
function SocialProof() {
  return (
    <section className="border-t bg-muted/40">
      <div className="container mx-auto px-4 py-20">
        <SectionHeader
          eyebrow="Ils nous font confiance"
          title="La voix des patients et des soignants"
        />
        <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
          <Testimonial
            quote="MediLink a transformé l'organisation de mon cabinet : agenda, dossiers et facturation laboratoire dans un seul outil. Je gagne au moins 5 heures par semaine."
            name="Dr. Amina K."
            role="Médecin généraliste"
          />
          <Testimonial
            quote="J'ai pu réserver une analyse, voir le prix et recevoir mes résultats sans me déplacer. Et un transport a été organisé pour ma mère en quelques minutes."
            name="Yacine B."
            role="Patient"
          />
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-4 md:grid-cols-4">
          <TrustBadge icon={ShieldCheck} label="Conforme HIPAA" />
          <TrustBadge icon={Lock} label="Données chiffrées" />
          <TrustBadge icon={Clock} label="Support 24/7" />
          <TrustBadge icon={Activity} label="Disponibilité 99,9%" />
        </div>
      </div>
    </section>
  );
}

function Testimonial({ quote, name, role }: { quote: string; name: string; role: string }) {
  return (
    <figure className="rounded-2xl border bg-card p-7 shadow-sm">
      <div className="mb-3 flex gap-0.5 text-warning">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star key={i} className="h-4 w-4 fill-current" />
        ))}
      </div>
      <blockquote className="text-pretty text-base leading-relaxed">
        “{quote}”
      </blockquote>
      <figcaption className="mt-5 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary">
          {name.charAt(0)}
        </div>
        <div>
          <div className="text-sm font-semibold">{name}</div>
          <div className="text-xs text-muted-foreground">{role}</div>
        </div>
      </figcaption>
    </figure>
  );
}

function TrustBadge({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm font-medium shadow-sm">
      <Icon className="h-4 w-4 text-primary" />
      {label}
    </div>
  );
}

/* ---------------------------- FOOTER -------------------------- */
function SiteFooter() {
  return (
    <footer className="border-t bg-card">
      {/* Emergency band */}
      <div className="bg-destructive text-destructive-foreground">
        <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 py-3 text-sm sm:flex-row">
          <div className="inline-flex items-center gap-2 font-semibold">
            <Ambulance className="h-4 w-4" />
            Urgences 24/7
          </div>
          <a
            href="tel:14"
            className="inline-flex items-center gap-2 rounded-md bg-background/10 px-3 py-1.5 font-semibold transition hover:bg-background/20"
          >
            <Phone className="h-4 w-4" />
            Appeler le 14 — SAMU
          </a>
        </div>
      </div>

      <div className="container mx-auto grid gap-10 px-4 py-12 md:grid-cols-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Stethoscope className="h-5 w-5" />
            </div>
            <span className="text-lg font-semibold">{PLATFORM_NAME}</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            La plateforme de santé tout-en-un pour patients, médecins et
            laboratoires.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <a
              href="#"
              className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            >
              <Apple className="h-4 w-4" /> App Store
            </a>
            <a
              href="#"
              className="inline-flex items-center gap-2 rounded-lg border bg-background px-3 py-2 text-sm font-medium transition hover:bg-muted"
            >
              <Play className="h-4 w-4" /> Google Play
            </a>
          </div>
        </div>

        <FooterCol
          title="Plateforme"
          links={[
            { label: "Fonctionnalités", href: "#" },
            { label: "Tarifs labo", href: "#" },
            { label: "Pour médecins", href: "/signup" },
            { label: "Pour laboratoires", href: "/signup" },
          ]}
        />
        <FooterCol
          title="Société"
          links={[
            { label: "À propos", href: "#" },
            { label: "Carrières", href: "#" },
            { label: "Blog santé", href: "#" },
            { label: "Contact", href: "#" },
          ]}
        />
        <FooterCol
          title="Légal"
          links={[
            { label: "Confidentialité", href: "#" },
            { label: "CGU", href: "#" },
            { label: "Sécurité", href: "#" },
            { label: "Cookies", href: "#" },
          ]}
        />
      </div>

      <div className="border-t">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} {PLATFORM_NAME}. Tous droits réservés.</span>
          <span>العربية / Français</span>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: { label: string; href: string }[];
}) {
  return (
    <div>
      <h4 className="text-sm font-semibold">{title}</h4>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.label}>
            <a
              href={l.href}
              className="text-sm text-muted-foreground transition hover:text-foreground"
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------- HELPERS -------------------------- */
function SectionHeader({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">
        {eyebrow}
      </div>
      <h2 className="text-balance text-3xl font-bold tracking-tight md:text-4xl">
        {title}
      </h2>
      {subtitle && (
        <p className="mx-auto mt-3 max-w-xl text-pretty text-muted-foreground">
          {subtitle}
        </p>
      )}
    </div>
  );
}

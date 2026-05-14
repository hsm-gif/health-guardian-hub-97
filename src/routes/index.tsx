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
import { useI18n } from "@/lib/i18n";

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

type Lang = "ar" | "fr";

const STR = {
  fr: {
    hero_badge: "La santé connectée, simplifiée",
    hero_title_1: "Toute votre santé,",
    hero_title_2: "réunie en un seul endroit",
    hero_desc:
      "MediLink connecte patients, médecins et laboratoires : réseau santé, prise de rendez-vous, soins à domicile, transport médical et gestion de laboratoire — sécurisé et accessible 24/7.",
    cta_patient: "Rejoindre comme patient",
    cta_partner: "Devenir partenaire de santé",
    badge_hipaa: "Conforme HIPAA",
    badge_encrypted: "Données chiffrées",
    badge_support: "Support 24/7",
    stat_patients: "Patients suivis",
    stat_pros: "Professionnels",
    stat_labs: "Laboratoires",
    stat_emergency: "Urgences & support",
    feat_eyebrow: "Comment ça marche",
    feat_title: "Une plateforme, tous vos besoins de santé",
    feat_subtitle:
      "Cinq piliers conçus pour fluidifier le parcours patient et l'opération des cabinets médicaux.",
    f1_t: "Réseau santé social",
    f1_d: "Un fil sécurisé pour les médecins et patients : conseils, vidéos éducatives et actualités santé vérifiées.",
    f2_t: "Rendez-vous intelligents",
    f2_d: "Réservez consultations en cabinet et analyses de laboratoire en quelques secondes, avec rappels automatiques.",
    f3_t: "Soins à domicile",
    f3_d: "Demandez un médecin chez vous à la demande, pour un suivi confortable et personnalisé.",
    f4_t: "Transport médical",
    f4_d: "Transport patient et urgences intégrés : du domicile à la clinique, en toute sécurité.",
    f5_t: "Gestion de laboratoire",
    f5_d: "Catalogue d'analyses, tarification transparente, QR-codes d'échantillons et facturation automatisée.",
    f6_t: "Messagerie sécurisée",
    f6_d: "Échangez avec votre équipe de soins via une messagerie chiffrée bout-en-bout.",
    dv_eyebrow: "Pour vous, pour eux",
    dv_title: "Pensé pour les patients et les professionnels",
    dv_p_title: "Pour les patients",
    dv_p_tag: "Plus simple. Plus rapide. Plus rassurant.",
    dv_p_1: "Réservation en ligne 24/7 pour consultations et analyses",
    dv_p_2: "Tarifs de laboratoire transparents avant réservation",
    dv_p_3: "Soins à domicile et transport médical d'urgence",
    dv_p_4: "Accès à votre dossier médical et ordonnances en un clic",
    dv_p_5: "Communauté santé pour apprendre et poser vos questions",
    dv_p_cta: "Créer mon compte patient",
    dv_pro_title: "Pour les professionnels",
    dv_pro_tag: "Digitalisez votre pratique sans complexité.",
    dv_pro_1: "Agenda unifié, dossiers patients et ordonnances assistées par IA",
    dv_pro_2: "Module laboratoire complet : échantillons, QR-codes, étiquettes",
    dv_pro_3: "Facturation professionnelle et registre de paiements",
    dv_pro_4: "Engagement patient via le réseau social santé",
    dv_pro_5: "Tableaux de bord et statistiques en temps réel",
    dv_pro_cta: "Devenir partenaire",
    pr_eyebrow: "Tarifs transparents",
    pr_title: "Voyez le prix avant de réserver",
    pr_subtitle:
      "Notre catalogue d'analyses est consultable publiquement, avec délais de rendu et conditions claires.",
    pr_col_code: "Code",
    pr_col_name: "Analyse",
    pr_col_time: "Délai",
    pr_col_price: "Prix",
    pr_note: "Tarifs indicatifs — votre laboratoire partenaire affiche ses prix définitifs.",
    pr_cta: "Voir le catalogue complet",
    sp_eyebrow: "Ils nous font confiance",
    sp_title: "La voix des patients et des soignants",
    sp_q1: "MediLink a transformé l'organisation de mon cabinet : agenda, dossiers et facturation laboratoire dans un seul outil. Je gagne au moins 5 heures par semaine.",
    sp_n1: "Dr. Amina K.",
    sp_r1: "Médecin généraliste",
    sp_q2: "J'ai pu réserver une analyse, voir le prix et recevoir mes résultats sans me déplacer. Et un transport a été organisé pour ma mère en quelques minutes.",
    sp_n2: "Yacine B.",
    sp_r2: "Patient",
    tb_uptime: "Disponibilité 99,9%",
    fo_emergency: "Urgences 24/7",
    fo_call: "Appeler le 14 — SAMU",
    fo_tagline: "La plateforme de santé tout-en-un pour patients, médecins et laboratoires.",
    fo_platform: "Plateforme",
    fo_company: "Société",
    fo_legal: "Légal",
    fo_l_features: "Fonctionnalités",
    fo_l_pricing: "Tarifs labo",
    fo_l_doctors: "Pour médecins",
    fo_l_labs: "Pour laboratoires",
    fo_l_about: "À propos",
    fo_l_careers: "Carrières",
    fo_l_blog: "Blog santé",
    fo_l_contact: "Contact",
    fo_l_privacy: "Confidentialité",
    fo_l_tos: "CGU",
    fo_l_security: "Sécurité",
    fo_l_cookies: "Cookies",
    fo_rights: "Tous droits réservés.",
    test_name_full: "Numération formule sanguine",
    test_name_gly: "Glycémie à jeun",
    test_name_tsh: "Bilan thyroïdien (TSH)",
    test_name_pcr: "Test PCR",
    test_name_cho: "Bilan lipidique complet",
    test_name_uro: "Examen cytobactériologique",
  },
  ar: {
    hero_badge: "صحة متصلة وأكثر بساطة",
    hero_title_1: "كل ما يخص صحتك،",
    hero_title_2: "في مكان واحد",
    hero_desc:
      "تربط منصة MediLink بين المرضى والأطباء والمخابر: شبكة صحية، حجز المواعيد، الرعاية المنزلية، النقل الطبي وإدارة المخبر — بأمان وعلى مدار الساعة.",
    cta_patient: "انضم كمريض",
    cta_partner: "كن شريكًا صحيًا",
    badge_hipaa: "متوافق مع HIPAA",
    badge_encrypted: "بيانات مشفّرة",
    badge_support: "دعم 24/7",
    stat_patients: "مريض متابع",
    stat_pros: "مهني صحي",
    stat_labs: "مخبر",
    stat_emergency: "طوارئ ودعم",
    feat_eyebrow: "كيف تعمل",
    feat_title: "منصة واحدة لكل احتياجاتك الصحية",
    feat_subtitle: "خمس ركائز لتسهيل رحلة المريض وعمل العيادات الطبية.",
    f1_t: "شبكة صحية اجتماعية",
    f1_d: "فضاء آمن للأطباء والمرضى: نصائح، فيديوهات تثقيفية وأخبار صحية موثوقة.",
    f2_t: "مواعيد ذكية",
    f2_d: "احجز استشارات وتحاليل المخبر في ثوانٍ، مع تذكيرات تلقائية.",
    f3_t: "الرعاية في المنزل",
    f3_d: "اطلب طبيبًا إلى منزلك عند الحاجة، لمتابعة مريحة وشخصية.",
    f4_t: "النقل الطبي",
    f4_d: "نقل المرضى والطوارئ مدمج: من المنزل إلى العيادة بأمان تام.",
    f5_t: "إدارة المخبر",
    f5_d: "كاتالوج التحاليل، تسعير شفاف، رموز QR للعينات وفوترة آلية.",
    f6_t: "مراسلة آمنة",
    f6_d: "تواصل مع فريقك الطبي عبر مراسلة مشفّرة من طرف إلى طرف.",
    dv_eyebrow: "لكم ولهم",
    dv_title: "مصمّمة للمرضى والمهنيين الصحيين",
    dv_p_title: "للمرضى",
    dv_p_tag: "أبسط. أسرع. أكثر طمأنينة.",
    dv_p_1: "حجز إلكتروني 24/7 للاستشارات والتحاليل",
    dv_p_2: "أسعار المخبر شفافة قبل الحجز",
    dv_p_3: "رعاية منزلية ونقل طبي طارئ",
    dv_p_4: "الوصول إلى ملفك الطبي ووصفاتك بنقرة واحدة",
    dv_p_5: "مجتمع صحي للتعلم وطرح الأسئلة",
    dv_p_cta: "إنشاء حساب مريض",
    dv_pro_title: "للمهنيين الصحيين",
    dv_pro_tag: "رقمنوا ممارستكم بدون تعقيد.",
    dv_pro_1: "أجندة موحدة، ملفات المرضى ووصفات بمساعدة الذكاء الاصطناعي",
    dv_pro_2: "وحدة مخبر متكاملة: عينات، رموز QR، ملصقات",
    dv_pro_3: "فوترة احترافية وسجل المدفوعات",
    dv_pro_4: "تفاعل المرضى عبر الشبكة الصحية",
    dv_pro_5: "لوحات قيادة وإحصائيات لحظية",
    dv_pro_cta: "كن شريكًا",
    pr_eyebrow: "أسعار شفافة",
    pr_title: "اطّلع على السعر قبل الحجز",
    pr_subtitle: "كاتالوج التحاليل متاح للعموم، مع آجال التسليم والشروط الواضحة.",
    pr_col_code: "الرمز",
    pr_col_name: "التحليل",
    pr_col_time: "الأجل",
    pr_col_price: "السعر",
    pr_note: "أسعار إرشادية — يعرض المخبر الشريك أسعاره النهائية.",
    pr_cta: "عرض الكاتالوج الكامل",
    sp_eyebrow: "يثقون بنا",
    sp_title: "صوت المرضى ومقدّمي الرعاية",
    sp_q1: "غيّرت MediLink تنظيم عيادتي: الأجندة، الملفات وفوترة المخبر في أداة واحدة. أوفّر 5 ساعات على الأقل أسبوعيًا.",
    sp_n1: "د. أمينة ك.",
    sp_r1: "طبيبة عامة",
    sp_q2: "حجزت تحليلًا، اطلعت على السعر وتلقيت نتائجي دون تنقل. كما تم تنظيم نقل لوالدتي خلال دقائق.",
    sp_n2: "ياسين ب.",
    sp_r2: "مريض",
    tb_uptime: "توفّر 99.9%",
    fo_emergency: "طوارئ 24/7",
    fo_call: "اتصل بـ 14 — الإسعاف",
    fo_tagline: "منصة الصحة المتكاملة للمرضى والأطباء والمخابر.",
    fo_platform: "المنصة",
    fo_company: "الشركة",
    fo_legal: "قانوني",
    fo_l_features: "الميزات",
    fo_l_pricing: "أسعار التحاليل",
    fo_l_doctors: "للأطباء",
    fo_l_labs: "للمخابر",
    fo_l_about: "من نحن",
    fo_l_careers: "وظائف",
    fo_l_blog: "مدونة الصحة",
    fo_l_contact: "اتصل بنا",
    fo_l_privacy: "الخصوصية",
    fo_l_tos: "شروط الاستخدام",
    fo_l_security: "الأمان",
    fo_l_cookies: "الكوكيز",
    fo_rights: "جميع الحقوق محفوظة.",
    test_name_full: "تعداد الدم الكامل",
    test_name_gly: "سكر الدم على الريق",
    test_name_tsh: "فحص الغدة الدرقية (TSH)",
    test_name_pcr: "فحص PCR",
    test_name_cho: "فحص الدهون الكامل",
    test_name_uro: "الفحص الجرثومي للبول",
  },
} as const;

function useStr() {
  const { lang } = useI18n();
  const l: Lang = lang === "ar" ? "ar" : "fr";
  return STR[l];
}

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
  const s = useStr();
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
            {s.hero_badge}
          </Badge>
          <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight md:text-6xl">
            {s.hero_title_1}{" "}
            <span className="bg-gradient-to-r from-primary to-[oklch(0.65_0.15_180)] bg-clip-text text-transparent">
              {s.hero_title_2}
            </span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg text-muted-foreground md:text-xl">
            {s.hero_desc}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link to={user ? "/dashboard" : "/signup"}>
                {s.cta_patient}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
              <Link to="/signup">{s.cta_partner}</Link>
            </Button>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-success" /> {s.badge_hipaa}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-4 w-4 text-success" /> {s.badge_encrypted}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-success" /> {s.badge_support}
            </span>
          </div>
        </div>

        {/* Stats strip */}
        <div className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-4 md:grid-cols-4">
          {[
            { k: "10k+", v: s.stat_patients },
            { k: "500+", v: s.stat_pros },
            { k: "120+", v: s.stat_labs },
            { k: "24/7", v: s.stat_emergency },
          ].map((st) => (
            <div
              key={st.v}
              className="rounded-xl border bg-card p-4 text-center shadow-sm"
            >
              <div className="text-2xl font-bold text-primary">{st.k}</div>
              <div className="mt-1 text-xs text-muted-foreground">{st.v}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* -------------------------- FEATURES -------------------------- */
function Features() {
  const s = useStr();
  const FEATURES = [
    { icon: Users, title: s.f1_t, desc: s.f1_d },
    { icon: Calendar, title: s.f2_t, desc: s.f2_d },
    { icon: Home, title: s.f3_t, desc: s.f3_d },
    { icon: Ambulance, title: s.f4_t, desc: s.f4_d },
    { icon: FlaskConical, title: s.f5_t, desc: s.f5_d },
    { icon: MessageCircle, title: s.f6_t, desc: s.f6_d },
  ];
  return (
    <section className="container mx-auto px-4 py-20">
      <SectionHeader
        eyebrow={s.feat_eyebrow}
        title={s.feat_title}
        subtitle={s.feat_subtitle}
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
  const s = useStr();
  return (
    <section className="border-y bg-muted/40">
      <div className="container mx-auto px-4 py-20">
        <SectionHeader eyebrow={s.dv_eyebrow} title={s.dv_title} />
        <div className="mx-auto mt-12 grid max-w-6xl gap-6 lg:grid-cols-2">
          <ValueCard
            tone="primary"
            icon={Heart}
            title={s.dv_p_title}
            tagline={s.dv_p_tag}
            items={[s.dv_p_1, s.dv_p_2, s.dv_p_3, s.dv_p_4, s.dv_p_5]}
            cta={{ to: "/signup", label: s.dv_p_cta }}
          />
          <ValueCard
            tone="success"
            icon={Stethoscope}
            title={s.dv_pro_title}
            tagline={s.dv_pro_tag}
            items={[s.dv_pro_1, s.dv_pro_2, s.dv_pro_3, s.dv_pro_4, s.dv_pro_5]}
            cta={{ to: "/signup", label: s.dv_pro_cta }}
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
function PricingSnapshot() {
  const s = useStr();
  const SAMPLE_TESTS = [
    { code: "NFS", name: s.test_name_full, price: "1 200 DZD", time: "24h" },
    { code: "GLY", name: s.test_name_gly, price: "600 DZD", time: "2h" },
    { code: "TSH", name: s.test_name_tsh, price: "1 800 DZD", time: "48h" },
    { code: "PCR", name: s.test_name_pcr, price: "4 500 DZD", time: "24h" },
    { code: "CHO", name: s.test_name_cho, price: "1 500 DZD", time: "24h" },
    { code: "URO", name: s.test_name_uro, price: "1 100 DZD", time: "48h" },
  ];
  return (
    <section className="container mx-auto px-4 py-20">
      <SectionHeader
        eyebrow={s.pr_eyebrow}
        title={s.pr_title}
        subtitle={s.pr_subtitle}
      />
      <div className="mx-auto mt-10 max-w-5xl overflow-hidden rounded-2xl border bg-card shadow-sm">
        <div className="hidden grid-cols-12 gap-4 border-b bg-muted/50 px-6 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground md:grid">
          <div className="col-span-2">{s.pr_col_code}</div>
          <div className="col-span-6">{s.pr_col_name}</div>
          <div className="col-span-2">{s.pr_col_time}</div>
          <div className="col-span-2 text-end">{s.pr_col_price}</div>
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
          <p className="text-sm text-muted-foreground">{s.pr_note}</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/signup">{s.pr_cta}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------ SOCIAL PROOF ------------------------ */
function SocialProof() {
  const s = useStr();
  return (
    <section className="border-t bg-muted/40">
      <div className="container mx-auto px-4 py-20">
        <SectionHeader eyebrow={s.sp_eyebrow} title={s.sp_title} />
        <div className="mx-auto mt-12 grid max-w-5xl gap-6 md:grid-cols-2">
          <Testimonial quote={s.sp_q1} name={s.sp_n1} role={s.sp_r1} />
          <Testimonial quote={s.sp_q2} name={s.sp_n2} role={s.sp_r2} />
        </div>

        <div className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-4 md:grid-cols-4">
          <TrustBadge icon={ShieldCheck} label={s.badge_hipaa} />
          <TrustBadge icon={Lock} label={s.badge_encrypted} />
          <TrustBadge icon={Clock} label={s.badge_support} />
          <TrustBadge icon={Activity} label={s.tb_uptime} />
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
  const s = useStr();
  return (
    <footer className="border-t bg-card">
      {/* Emergency band */}
      <div className="bg-destructive text-destructive-foreground">
        <div className="container mx-auto flex flex-col items-center justify-between gap-3 px-4 py-3 text-sm sm:flex-row">
          <div className="inline-flex items-center gap-2 font-semibold">
            <Ambulance className="h-4 w-4" />
            {s.fo_emergency}
          </div>
          <a
            href="tel:14"
            className="inline-flex items-center gap-2 rounded-md bg-background/10 px-3 py-1.5 font-semibold transition hover:bg-background/20"
          >
            <Phone className="h-4 w-4" />
            {s.fo_call}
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
          <p className="mt-3 text-sm text-muted-foreground">{s.fo_tagline}</p>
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
          title={s.fo_platform}
          links={[
            { label: s.fo_l_features, href: "/#features" },
            { label: s.fo_l_pricing, href: "/pricing" },
            { label: s.fo_l_doctors, href: "/signup" },
            { label: s.fo_l_labs, href: "/signup" },
          ]}
        />
        <FooterCol
          title={s.fo_company}
          links={[
            { label: s.fo_l_about, href: "/about" },
            { label: s.fo_l_careers, href: "/about" },
            { label: s.fo_l_blog, href: "/about" },
            { label: s.fo_l_contact, href: "/contact" },
          ]}
        />
        <FooterCol
          title={s.fo_legal}
          links={[
            { label: s.fo_l_privacy, href: "/legal/privacy" },
            { label: s.fo_l_tos, href: "/legal/terms" },
            { label: s.fo_l_security, href: "/legal/privacy" },
            { label: s.fo_l_cookies, href: "/legal/privacy" },
          ]}
        />
      </div>

      <div className="border-t">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-muted-foreground sm:flex-row">
          <span>© {new Date().getFullYear()} {PLATFORM_NAME}. {s.fo_rights}</span>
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

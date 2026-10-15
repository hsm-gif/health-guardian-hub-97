import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Building2,
  FlaskConical,
  Pill,
  Stethoscope,
  User,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  ArchFrame,
  MuqarnasDivider,
  RubElHizb,
  ZelligeBackground,
} from "@/components/brand/andalus";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { fmt, useI18n } from "@/lib/i18n";

// É10: "Comment ça marche", one tab per audience, four steps each. Only
// features that exist in the platform.
export const Route = createFileRoute("/comment-ca-marche")({
  component: withPublicLayout(HowItWorksPage),
  head: () => ({
    meta: [
      { title: "Comment ça marche — MediLink" },
      {
        name: "description",
        content:
          "Patients, médecins, pharmacies, laboratoires et cliniques : ce que chacun fait sur MediLink, en quatre étapes.",
      },
    ],
  }),
});

type Audience = "patients" | "doctors" | "pharmacies" | "labs" | "clinics";

const AUDIENCES: { id: Audience; icon: LucideIcon; to: string }[] = [
  { id: "patients", icon: User, to: "/medecins" },
  { id: "doctors", icon: Stethoscope, to: "/signup" },
  { id: "pharmacies", icon: Pill, to: "/pharmacist-signup" },
  { id: "labs", icon: FlaskConical, to: "/contact" },
  { id: "clinics", icon: Building2, to: "/demo" },
];

function HowItWorksPage() {
  const { t } = useI18n();
  return (
    <div>
      <section className="relative isolate overflow-hidden border-b">
        <ZelligeBackground className="-z-10" opacity={0.045} />
        <div className="container mx-auto max-w-3xl px-4 py-14 text-center">
          <RubElHizb filled className="mx-auto h-8 w-8 text-gold-ink" />
          <h1 className="font-display mt-4 text-4xl font-semibold md:text-5xl">{t("how_title")}</h1>
          <p className="mt-4 text-lg text-muted-foreground">{t("how_intro")}</p>
        </div>
      </section>

      <div className="container mx-auto max-w-5xl px-4 py-12">
        <Tabs defaultValue="patients">
          <TabsList className="mx-auto flex h-auto w-full max-w-3xl flex-wrap justify-center gap-1">
            {AUDIENCES.map(({ id, icon: Icon }) => (
              <TabsTrigger key={id} value={id} className="gap-1.5">
                <Icon className="h-4 w-4" aria-hidden="true" />
                {t(`how_tab_${id}`)}
              </TabsTrigger>
            ))}
          </TabsList>

          {AUDIENCES.map(({ id, to }) => (
            <TabsContent key={id} value={id} className="mt-8">
              <p className="mx-auto max-w-2xl text-center text-lg">{t(`how_${id}_lead`)}</p>
              <MuqarnasDivider className="mx-auto my-6 max-w-xs" />
              <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <li key={n}>
                    <ArchFrame className="h-full p-5 pt-8">
                      <span className="block text-xs font-semibold text-gold-ink">
                        {fmt(t("how_step"), { n })}
                      </span>
                      <span className="mt-1 block font-semibold">{t(`how_${id}_${n}_t`)}</span>
                      <span className="mt-2 block text-sm text-muted-foreground">
                        {t(`how_${id}_${n}_d`)}
                      </span>
                    </ArchFrame>
                  </li>
                ))}
              </ol>
              <div className="mt-8 text-center">
                <Button asChild size="lg">
                  <Link to={to}>
                    {t(`how_${id}_cta`)}{" "}
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </TabsContent>
          ))}
        </Tabs>
      </div>
    </div>
  );
}

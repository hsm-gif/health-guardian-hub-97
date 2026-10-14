import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import { listFaq } from "@/lib/blog.functions";
import { faqJsonLd, jsonLdScript } from "@/lib/seo-jsonld";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
const BASE_URL = "https://health-guardian-hub-97.lovable.app";

const FALLBACK_FAQ: Array<{
  id: string;
  question: string;
  answer_md: string;
  category: string | null;
}> = [
  {
    id: "f1",
    question: "Comment prendre un rendez-vous médical ?",
    answer_md:
      "Rendez-vous sur la fiche d'un médecin et cliquez sur **Prendre rendez-vous**. Vous recevrez une confirmation par SMS et email.",
    category: "Patients",
  },
  {
    id: "f2",
    question: "Mes données médicales sont-elles sécurisées ?",
    answer_md:
      "Oui. Toutes les données sont chiffrées au repos et en transit, hébergées en conformité avec les normes santé.",
    category: "Sécurité",
  },
  {
    id: "f3",
    question: "Comment ouvrir un cabinet sur la plateforme ?",
    answer_md:
      "Créez un compte professionnel, puis ajoutez votre carte CPS pour vérification. L'équipe valide sous 48h.",
    category: "Professionnels",
  },
];

export const Route = createFileRoute("/faq")({
  component: withPublicLayout(FaqPage),
  head: () => ({
    meta: [
      { title: "FAQ — Plateforme Santé" },
      {
        name: "description",
        content:
          "Réponses aux questions fréquentes : rendez-vous, sécurité, professionnels.",
      },
      { property: "og:title", content: "FAQ — Plateforme Santé" },
      {
        property: "og:description",
        content: "Questions fréquentes des patients et des professionnels.",
      },
      { property: "og:url", content: `${BASE_URL}/faq` },
    ],
    links: [{ rel: "canonical", href: `${BASE_URL}/faq` }],
    scripts: [
      jsonLdScript(
        faqJsonLd(
          FALLBACK_FAQ.map((f) => ({ q: f.question, a: f.answer_md })),
        ),
      ),
    ],
  }),
});

function FaqPage() {
  const { t } = useI18n();
  const fetcher = useServerFn(listFaq);
  const { data } = useQuery({
    queryKey: ["faq"],
    queryFn: () => fetcher(),
  });
  const items = data?.faq?.length ? data.faq : FALLBACK_FAQ;

  const byCategory = items.reduce<
    Record<string, typeof items>
  >((acc, it) => {
    const k = it.category ?? t("faq_general");
    (acc[k] ||= []).push(it);
    return acc;
  }, {});

  return (
    <div className="container mx-auto max-w-3xl px-4 py-12">
      <h1 className="mb-6 text-4xl font-bold">FAQ</h1>
      <p className="mb-8 text-muted-foreground">
        {t("faq_subtitle")}
      </p>

      <div className="space-y-8">
        {Object.entries(byCategory).map(([cat, entries]) => (
          <section key={cat}>
            <h2 className="mb-3 text-xl font-semibold">{cat}</h2>
            <Accordion type="single" collapsible className="w-full">
              {entries.map((it) => (
                <AccordionItem key={it.id} value={it.id}>
                  <AccordionTrigger className="text-start">
                    {it.question}
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="prose prose-sm dark:prose-invert">
                      <ReactMarkdown>{it.answer_md}</ReactMarkdown>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        ))}
      </div>
    </div>
  );
}

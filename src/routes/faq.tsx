import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import { listFaq } from "@/lib/blog.functions";
import { faqJsonLd } from "@/lib/seo-jsonld";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
const BASE_URL = "https://health-guardian-hub-97.lovable.app";

// Built-in questions by audience, in the three languages (src/i18n/guide.ts).
// Entries published by the team (faq_entries, one language) follow them.
const FAQ_SECTIONS: { cat: string; count: number }[] = [
  { cat: "patients", count: 4 },
  { cat: "doctors", count: 3 },
  { cat: "pharmacies", count: 2 },
  { cat: "labs", count: 2 },
  { cat: "security", count: 3 },
];

export const Route = createFileRoute("/faq")({
  component: withPublicLayout(FaqPage),
  head: () => ({
    meta: [
      { title: "FAQ — MediLink" },
      {
        name: "description",
        content:
          "Réponses aux questions fréquentes des patients, médecins, pharmacies et laboratoires.",
      },
      { property: "og:title", content: "FAQ — MediLink" },
      { property: "og:url", content: `${BASE_URL}/faq` },
    ],
    links: [{ rel: "canonical", href: `${BASE_URL}/faq` }],
  }),
});

function FaqPage() {
  const { t } = useI18n();
  const fetcher = useServerFn(listFaq);
  const { data } = useQuery({
    queryKey: ["faq"],
    queryFn: () => fetcher(),
  });
  const published = data?.faq ?? [];

  const sections = FAQ_SECTIONS.map(({ cat, count }) => ({
    cat,
    title: t(`faqx_cat_${cat}`),
    items: Array.from({ length: count }, (_, i) => ({
      id: `${cat}-${i + 1}`,
      q: t(`faqx_${cat}_${i + 1}_q`),
      a: t(`faqx_${cat}_${i + 1}_a`),
    })),
  }));
  // Structured data in the language shown (search engines read the rendered page).
  const jsonLd = faqJsonLd(sections.flatMap((s) => s.items.map(({ q, a }) => ({ q, a }))));

  return (
    <div className="container mx-auto max-w-3xl px-4 py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <h1 className="font-display mb-6 text-4xl font-semibold">{t("faqx_title")}</h1>
      <p className="mb-8 text-muted-foreground">{t("faq_subtitle")}</p>

      <div className="space-y-8">
        {sections.map((s) => (
          <section key={s.cat} aria-labelledby={`faq-${s.cat}`}>
            <h2 id={`faq-${s.cat}`} className="mb-3 text-xl font-semibold">
              {s.title}
            </h2>
            <Accordion type="single" collapsible className="w-full">
              {s.items.map((it) => (
                <AccordionItem key={it.id} value={it.id}>
                  <AccordionTrigger className="text-start">{it.q}</AccordionTrigger>
                  <AccordionContent>
                    <p className="text-sm text-muted-foreground">{it.a}</p>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        ))}

        {published.length > 0 && (
          <section aria-labelledby="faq-more">
            <h2 id="faq-more" className="mb-3 text-xl font-semibold">
              {t("faqx_more")}
            </h2>
            <Accordion type="single" collapsible className="w-full">
              {published.map((it) => (
                <AccordionItem key={it.id} value={it.id}>
                  <AccordionTrigger className="text-start">{it.question}</AccordionTrigger>
                  <AccordionContent>
                    <div className="prose prose-sm dark:prose-invert">
                      <ReactMarkdown>{it.answer_md}</ReactMarkdown>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </section>
        )}
      </div>
    </div>
  );
}

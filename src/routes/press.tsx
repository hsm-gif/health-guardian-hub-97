import { createFileRoute } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { Mail, Newspaper, Image as ImageIcon, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
import { CONTACT } from "@/lib/contact-info";
const BASE_URL = "https://health-guardian-hub-97.lovable.app";

export const Route = createFileRoute("/press")({
  component: withPublicLayout(PressPage),
  head: () => ({
    meta: [
      { title: "Espace Presse — Plateforme Santé" },
      {
        name: "description",
        content:
          "Communiqués, dossier de presse et contacts médias de la plateforme santé.",
      },
      { property: "og:title", content: "Espace Presse" },
      {
        property: "og:description",
        content: "Communiqués, dossier de presse et contacts médias.",
      },
      { property: "og:url", content: `${BASE_URL}/press` },
    ],
    links: [{ rel: "canonical", href: `${BASE_URL}/press` }],
  }),
});

function PressPage() {
  const { t } = useI18n();
  return (
    <div className="container mx-auto max-w-4xl px-4 py-12">
      <h1 className="mb-2 text-4xl font-bold">{t("press_title")}</h1>
      <p className="mb-10 text-muted-foreground">
        {t("press_subtitle")}
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="p-6">
            <Newspaper className="mb-3 h-6 w-6 text-primary" />
            <h2 className="text-lg font-semibold">{t("press_kit")}</h2>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              {t("press_kit_desc")}
            </p>
            <Button variant="outline" size="sm" disabled>
              <Download className="me-2 h-4 w-4" /> {t("press_soon")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <ImageIcon className="mb-3 h-6 w-6 text-primary" />
            <h2 className="text-lg font-semibold">{t("press_logos")}</h2>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              Kit de marque (PNG, SVG).
            </p>
            <Button variant="outline" size="sm" disabled>
              <Download className="me-2 h-4 w-4" /> {t("press_soon")}
            </Button>
          </CardContent>
        </Card>

        <Card className="sm:col-span-2">
          <CardContent className="p-6">
            <Mail className="mb-3 h-6 w-6 text-primary" />
            <h2 className="text-lg font-semibold">{t("press_contact")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("press_write_us")}{" "}
              <a
                href={`mailto:${CONTACT.email}`}
                className="text-primary underline"
              >
                {CONTACT.email}
              </a>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

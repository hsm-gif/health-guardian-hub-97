import { createFileRoute } from "@tanstack/react-router";
import { Mail, Phone, MapPin } from "lucide-react";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
import { CONTACT, EMERGENCY_NUMBER } from "@/lib/contact-info";
export const Route = createFileRoute("/contact")({
  head: () => ({
    meta: [
      { title: "Contact — MediLink" },
      {
        name: "description",
        content:
          "Contactez l'équipe MediLink pour une démo, un partenariat ou du support technique.",
      },
      { property: "og:title", content: "Contact — MediLink" },
      { property: "og:description", content: "Notre équipe vous répond." },
    ],
  }),
  component: withPublicLayout(ContactPage),
});

function ContactPage() {
  const { t } = useI18n();
  return (
    <div className="bg-background">
      <div className="container mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-4xl font-bold tracking-tight">{t("contact_title")}</h1>
        <p className="mt-3 text-muted-foreground">{t("contact_intro")}</p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <ContactCard
            icon={Mail}
            title={t("common_email")}
            value={CONTACT.email}
            href={`mailto:${CONTACT.email}`}
          />
          <ContactCard
            icon={Phone}
            title={t("phone")}
            value={CONTACT.phoneDisplay}
            href={CONTACT.phoneHref}
          />
          <ContactCard icon={MapPin} title={t("address")} value={t("contact_address_value")} />
        </div>

        <div className="mt-10 rounded-xl border bg-card p-6">
          <h2 className="text-lg font-semibold">{t("contact_emergency_title")}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {t("contact_emergency")}{" "}
            <a href={`tel:${EMERGENCY_NUMBER}`} className="font-semibold text-destructive">
              {EMERGENCY_NUMBER}
            </a>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

function ContactCard({
  icon: Icon,
  title,
  value,
  href,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  value: string;
  href?: string;
}) {
  const inner = (
    <div className="rounded-xl border bg-card p-5 transition hover:bg-muted/40">
      <Icon className="h-5 w-5 text-primary" />
      <div className="mt-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      <div className="mt-1 text-sm font-medium">
        <bdi>{value}</bdi>
      </div>
    </div>
  );
  return href ? <a href={href}>{inner}</a> : inner;
}

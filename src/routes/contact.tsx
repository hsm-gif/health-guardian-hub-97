import { createFileRoute } from "@tanstack/react-router";
import { Mail, Phone, MapPin } from "lucide-react";

import { withPublicLayout } from "@/components/layout/PublicLayout";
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
  return (
    <div className="bg-background">

      <div className="container mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-4xl font-bold tracking-tight">Nous contacter</h1>
        <p className="mt-3 text-muted-foreground">
          Une question, une démo, un partenariat ? Notre équipe vous répond
          sous 24 heures ouvrées.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          <ContactCard
            icon={Mail}
            title="Email"
            value="contact@medilink.dz"
            href="mailto:contact@medilink.dz"
          />
          <ContactCard
            icon={Phone}
            title="Téléphone"
            value="+213 (0) 555 00 00 00"
            href="tel:+213555000000"
          />
          <ContactCard
            icon={MapPin}
            title="Adresse"
            value="Alger, Algérie"
          />
        </div>

        <div className="mt-10 rounded-xl border bg-card p-6">
          <h2 className="text-lg font-semibold">Urgence médicale</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Pour toute urgence vitale, contactez immédiatement le SAMU au{" "}
            <a href="tel:14" className="font-semibold text-destructive">
              14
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
      <div className="mt-1 text-sm font-medium">{value}</div>
    </div>
  );
  return href ? <a href={href}>{inner}</a> : inner;
}

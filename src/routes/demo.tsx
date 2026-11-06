import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Clock, Mail, ShieldCheck, Sparkles, Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

import { withPublicLayout } from "@/components/layout/PublicLayout";
import { fmt, useI18n } from "@/lib/i18n";
export const Route = createFileRoute("/demo")({
  component: withPublicLayout(DemoPage),
  head: () => ({
    meta: [
      { title: "Essai gratuit 7 jours — MediLink" },
      {
        name: "description",
        content:
          "Testez gratuitement MediLink pendant 7 jours. Toutes les fonctionnalités, sans engagement. Activation du compte après essai auprès du service commercial.",
      },
    ],
  }),
});

const STEPS = [
  { icon: Sparkles, title: "demo_step1_t", text: "demo_step1" },
  { icon: Clock, title: "demo_step2_t", text: "demo_step2" },
  { icon: Lock, title: "demo_step3_t", text: "demo_step3" },
  { icon: Mail, title: "demo_step4_t", text: "demo_step4" },
];

const INCLUDED = [
  "demo_inc_records",
  "demo_inc_appts",
  "demo_inc_billing",
  "demo_inc_users",
  "demo_inc_languages",
  "demo_inc_backup",
];

function DemoPage() {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto py-16 px-4 max-w-4xl">
        <div className="text-center mb-12 space-y-4">
          <Badge variant="secondary" className="mb-2">
            <Sparkles className="h-3 w-3" /> {t("demo_badge")}
          </Badge>
          <h1 className="text-4xl md:text-5xl font-bold">{t("demo_title")}</h1>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">{t("demo_intro")}</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Button asChild size="lg">
              <Link to="/signup">
                {t("demo_start")}
                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/contact">
                <Mail className="h-4 w-4" />
                {t("demo_talk_sales")}
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 mb-10">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Card key={s.title}>
                <CardContent className="pt-6">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">
                        {fmt(t("demo_step_n"), { n: i + 1 })}
                      </p>
                      <h3 className="font-semibold mb-1">{t(s.title)}</h3>
                      <p className="text-sm text-muted-foreground">{t(s.text)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="mb-10">
          <CardContent className="pt-6">
            <h2 className="font-semibold text-lg mb-4 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              {t("demo_included")}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {INCLUDED.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                  <span>{t(item)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="pt-6 text-sm space-y-2">
            <p className="font-semibold flex items-center gap-2 text-foreground">
              <Clock className="h-4 w-4 text-warning-ink" />
              {t("demo_after_title")}
            </p>
            <p className="text-muted-foreground">{t("demo_after")}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

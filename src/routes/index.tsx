import { createFileRoute, Link } from "@tanstack/react-router";
import { Stethoscope, FileText, Upload, Printer, Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppHeader } from "@/components/AppHeader";
import { useI18n } from "@/lib/i18n";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  const { t } = useI18n();
  const { user } = useAuth();

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main>
        <section className="container mx-auto px-4 py-16 md:py-24">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-6 inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft">
              <Stethoscope className="h-8 w-8 text-primary" />
            </div>
            <h1 className="text-4xl font-bold leading-tight md:text-5xl">
              {t("hero_title")}
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">{t("hero_desc")}</p>
            <div className="mt-8 flex justify-center gap-3">
              <Button asChild size="lg">
                <Link to={user ? "/dashboard" : "/signup"}>{t("get_started")}</Link>
              </Button>
              {!user && (
                <Button asChild variant="outline" size="lg">
                  <Link to="/login">{t("login")}</Link>
                </Button>
              )}
            </div>
          </div>
        </section>

        <section className="container mx-auto px-4 pb-20">
          <div className="mx-auto grid max-w-5xl gap-6 md:grid-cols-3">
            <FeatureCard
              icon={<FileText className="h-6 w-6" />}
              title={t("feature_records")}
              desc={t("feature_records_desc")}
            />
            <FeatureCard
              icon={<Upload className="h-6 w-6" />}
              title={t("feature_files")}
              desc={t("feature_files_desc")}
            />
            <FeatureCard
              icon={<Printer className="h-6 w-6" />}
              title={t("feature_print")}
              desc={t("feature_print_desc")}
            />
          </div>
        </section>
      </main>
      <footer className="border-t py-6 text-center text-sm text-muted-foreground">
        <Languages className="me-2 inline h-4 w-4" />
        العربية / Français
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm transition hover:shadow-md">
      <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        {icon}
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
    </div>
  );
}

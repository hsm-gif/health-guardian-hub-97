import { createFileRoute } from "@tanstack/react-router";
import { BadgeCheck, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Logo } from "@/components/brand/Logo";
import { TimelineView } from "@/components/patients/PatientTimeline";
import {
  ArchFrame,
  ArchOutline,
  MuqarnasDivider,
  RubElHizb,
  ZelligeBackground,
} from "@/components/brand/andalus";
import { withPublicLayout } from "@/components/layout/PublicLayout";
import { contrastRatio, parseOklch, toHex } from "@/lib/color-contrast";
import { CHOSEN_TRACK, TRACKS, trackStyle, type Track, type TokenSet } from "@/lib/design-tracks";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Internal page of É8: the two graphic tracks side by side (not indexed).
export const Route = createFileRoute("/design")({
  component: withPublicLayout(DesignPage),
  head: () => ({
    meta: [{ title: "MediLink — Design" }, { name: "robots", content: "noindex" }],
    // Only for the "cloud" preview: the platform no longer uses Space Grotesk.
    links: [
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@600&display=swap",
      },
    ],
  }),
});

const SWATCHES = [
  "primary",
  "emerald-ink",
  "gold-ink",
  "terracotta-ink",
  "destructive",
  "muted-foreground",
  "foreground",
];

function ratio(tokens: TokenSet, fg: string, bg = "background") {
  const a = parseOklch(tokens[fg] ?? "");
  const b = parseOklch(tokens[bg] ?? "");
  return a && b ? contrastRatio(a, b) : 0;
}

function Preview({ track, theme }: { track: Track; theme: "light" | "dark" }) {
  const { t, lang } = useI18n();
  const tokens = track[theme];
  const display = { fontFamily: lang === "ar" ? track.arabicDisplayFont : track.displayFont };
  const andalus = track.id === "andalus";
  return (
    <div
      className={cn(
        theme === "dark" && "dark",
        "rounded-xl border bg-background p-4 text-foreground",
      )}
      style={trackStyle(tokens)}
    >
      <p className="mb-3 text-xs font-medium text-muted-foreground">
        {t(theme === "dark" ? "design_dark" : "design_light")}
      </p>
      {/* Brand area: ornament allowed. */}
      <div className="relative overflow-hidden rounded-lg border bg-card p-5">
        {andalus && <ZelligeBackground opacity={theme === "dark" ? 0.07 : 0.05} />}
        <div className="relative">
          {andalus ? (
            <RubElHizb nodes className="mb-3 h-9 w-9 text-gold-ink" />
          ) : (
            <Logo className="mb-3 h-9 w-9" />
          )}
          <h3 className="text-2xl font-semibold" style={display}>
            {t("design_sample_title")}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{t("design_sample_text")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm">{t("design_sample_primary")}</Button>
            <Button size="sm" variant="outline">
              {t("design_sample_secondary")}
            </Button>
            <Badge
              variant="outline"
              className={cn("gap-1", andalus ? "border-gold text-gold-ink" : "text-primary")}
            >
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {t("design_sample_verified")}
            </Badge>
          </div>
        </div>
      </div>
      {andalus && <MuqarnasDivider className="my-3" />}
      {/* Clinical area: never any ornament. */}
      <div className={cn("rounded-lg border bg-card p-4", !andalus && "mt-3")}>
        <p className="mb-2 text-sm font-semibold">{t("design_sample_record")}</p>
        <dl className="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-muted-foreground">{t("design_sample_bp")}</dt>
          <dd className="num-ltr font-medium">12/8</dd>
          <dd className="text-xs font-medium text-emerald-ink">{t("design_sample_normal")}</dd>
          <dt className="text-muted-foreground">{t("design_sample_glucose")}</dt>
          <dd className="num-ltr font-medium">1,18 g/L</dd>
          <dd className="text-xs font-medium text-terracotta-ink">{t("design_sample_watch")}</dd>
        </dl>
      </div>
      <p className="mt-4 mb-2 text-xs font-medium text-muted-foreground">{t("design_palette")}</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SWATCHES.map((name) => {
          const c = parseOklch(tokens[name] ?? "");
          const r = ratio(tokens, name);
          return (
            <li key={name} className="flex items-center gap-2 text-xs">
              <span
                className="h-6 w-6 shrink-0 rounded-md border"
                style={{ background: tokens[name] }}
                aria-hidden="true"
              />
              <span className="min-w-0">
                <span className="block truncate font-medium">{name}</span>
                <span className="num-ltr text-muted-foreground">
                  {c ? toHex(c) : ""} · {r.toFixed(1)}:1
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DesignPage() {
  const { t } = useI18n();
  return (
    <div className="container mx-auto max-w-6xl px-4 py-12">
      <h1 className="font-display text-4xl font-semibold">{t("design_title")}</h1>
      <p className="mt-3 max-w-3xl text-muted-foreground">{t("design_intro")}</p>
      <p className="mt-2 max-w-3xl text-sm">{t("design_why")}</p>

      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        {TRACKS.map((track) => (
          <section key={track.id} aria-labelledby={`track-${track.id}`}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 id={`track-${track.id}`} className="text-xl font-semibold">
                {t(track.name)}
              </h2>
              {track.id === CHOSEN_TRACK && (
                <Badge className="gap-1">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("design_chosen")}
                </Badge>
              )}
            </div>
            <p className="mb-4 text-sm text-muted-foreground">{t(track.summary)}</p>
            <div className="grid gap-4">
              <Preview track={track} theme="light" />
              <Preview track={track} theme="dark" />
            </div>
          </section>
        ))}
      </div>

      <section className="mt-14" aria-labelledby="motifs">
        <h2 id="motifs" className="font-display text-2xl font-semibold">
          {t("design_motifs")}
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <Card className="flex flex-col items-center gap-3 p-5 text-center">
            <RubElHizb nodes className="h-16 w-16 text-primary" />
            <p className="text-sm">{t("design_motif_star")}</p>
          </Card>
          <Card className="relative flex flex-col items-center gap-3 overflow-hidden p-5 text-center">
            <ZelligeBackground opacity={0.12} />
            <div className="relative h-16" />
            <p className="relative text-sm">{t("design_motif_zellige")}</p>
          </Card>
          <ArchFrame className="flex flex-col items-center gap-3 p-5 pt-10 text-center">
            <ArchOutline className="h-16 w-12 text-gold-ink" />
            <p className="text-sm">{t("design_motif_arch")}</p>
          </ArchFrame>
          <Card className="flex flex-col items-center justify-center gap-3 p-5 text-center">
            <MuqarnasDivider className="h-3 opacity-80" />
            <p className="text-sm">{t("design_motif_muqarnas")}</p>
          </Card>
          <Card className="flex flex-col items-center gap-3 p-5 text-center">
            <div className="flex items-center gap-3">
              <Logo className="h-14 w-14" />
              <Logo mono className="h-14 w-14 text-foreground" />
            </div>
            <p className="text-sm">{t("design_motif_logo")}</p>
          </Card>
        </div>
      </section>

      <section className="mt-14" aria-labelledby="timeline">
        <h2 id="timeline" className="font-display text-2xl font-semibold">
          {t("design_tl_title")}
        </h2>
        <div className="mt-5 max-w-2xl">
          <TimelineView
            sources={{
              visits: [
                {
                  id: "v1",
                  visit_date: "2026-03-10",
                  diagnosis: t("design_tl_sample_dx"),
                  symptoms: t("design_tl_sample_symptoms"),
                },
              ],
              prescriptions: [
                {
                  id: "p1",
                  created_at: "2026-03-10T10:00:00Z",
                  medication: "Amlodipine",
                  dosage: "5 mg",
                  revoked_at: null,
                },
              ],
              labs: [
                {
                  id: "l1",
                  collected_at: "2026-03-12T08:00:00Z",
                  test_type: t("design_tl_sample_lab"),
                  status: "collected",
                  validated_at: null,
                },
              ],
              vaccinations: [
                {
                  id: "x1",
                  administered_on: "2025-11-02",
                  vaccine: t("design_tl_sample_vaccine"),
                  lot_number: null,
                },
              ],
              files: [
                {
                  id: "f1",
                  created_at: "2025-06-20T09:00:00Z",
                  file_name: t("design_tl_sample_file"),
                  category: null,
                },
              ],
              history: [
                {
                  id: "h1",
                  occurred_at: "2012-01-01",
                  created_at: "2025-01-01T00:00:00Z",
                  type: "chronic",
                  description: t("design_tl_sample_history"),
                },
              ],
            }}
          />
        </div>
      </section>

      <section className="mt-14" aria-labelledby="rules">
        <h2 id="rules" className="font-display text-2xl font-semibold">
          {t("design_rules")}
        </h2>
        <ul className="mt-4 grid gap-2 text-sm">
          {[
            "design_rule_layer",
            "design_rule_never",
            "design_rule_contrast",
            "design_rule_motion",
            "design_rule_weight",
          ].map((k) => (
            <li key={k} className="flex gap-2">
              <RubElHizb filled className="mt-1 h-3 w-3 shrink-0 text-gold-ink" />
              {t(k)}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

import { Pill, Stethoscope, User, type LucideIcon } from "lucide-react";
import { ArchFrame, RubElHizb } from "@/components/brand/andalus";
import { ALGERIA_OUTLINE, ALGERIA_VIEWBOX, WILAYA_SEATS } from "@/lib/algeria-map.data";
import {
  JOURNEY,
  arcPath,
  avoidedTripKm,
  formatKm,
  seat,
  seatDistanceKm,
} from "@/lib/care-journey";
import { fmt, useI18n } from "@/lib/i18n";
import { WILAYAS } from "@/lib/wilayas";
import { cn } from "@/lib/utils";

const ROLE: Record<
  "patient" | "doctor" | "pharmacy",
  { icon: LucideIcon; tone: string; title: string; text: string; label: string }
> = {
  patient: {
    icon: User,
    tone: "text-primary",
    title: "landing_map_step_patient",
    text: "landing_map_step_patient_text",
    label: "landing_map_role_patient",
  },
  doctor: {
    icon: Stethoscope,
    tone: "text-emerald-ink",
    title: "landing_map_step_doctor",
    text: "landing_map_step_doctor_text",
    label: "landing_map_role_doctor",
  },
  pharmacy: {
    icon: Pill,
    tone: "text-terracotta-ink",
    title: "landing_map_step_pharmacy",
    text: "landing_map_step_pharmacy_text",
    label: "landing_map_role_pharmacy",
  },
};

// The pharmacy is in the patient's town: drawn a little apart so both show.
const PHARMACY_OFFSET = { x: 96, y: -70 };

const pct = (v: number, total: number) => `${(v / total) * 100}%`;

/**
 * Home page section of É10: a patient of the Far South, a specialist in
 * Algiers and a nearby pharmacy, each behind their screen, on a map of the
 * 69 wilayas. Pure SVG (a few KB); animation only when motion is allowed.
 */
export function AlgeriaCareMap() {
  const { t, lang } = useI18n();
  const city = (code: string) => {
    const w = WILAYAS.find((x) => x.code === code);
    return w ? (lang === "ar" ? w.nameAr : w.name) : code;
  };
  const patient = JOURNEY.find((s) => s.role === "patient")!;
  const doctor = JOURNEY.find((s) => s.role === "doctor")!;
  const from = seat(patient.wilaya);
  const to = seat(doctor.wilaya);
  const pharmacy = { x: from.x + PHARMACY_OFFSET.x, y: from.y + PHARMACY_OFFSET.y };
  const distance = formatKm(seatDistanceKm(patient.wilaya, doctor.wilaya), lang);
  const { width: W, height: H } = ALGERIA_VIEWBOX;
  const markers = [
    { role: "patient" as const, ...from },
    { role: "doctor" as const, ...to },
    { role: "pharmacy" as const, ...pharmacy },
  ];

  return (
    <section className="container mx-auto px-4 py-16 md:py-24" aria-labelledby="algeria-map-title">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
          {t("landing_map_eyebrow")}
        </p>
        <h2
          id="algeria-map-title"
          className="font-display mt-3 text-4xl font-semibold tracking-tight md:text-5xl"
        >
          {t("landing_map_title")}
        </h2>
        <p className="mt-4 text-lg text-muted-foreground">{t("landing_map_sub")}</p>
      </div>

      <div className="mx-auto mt-12 grid max-w-6xl items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
        <figure className="relative mx-auto w-full max-w-xl">
          <div className="relative" style={{ aspectRatio: `${W} / ${H}` }}>
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="absolute inset-0 h-full w-full"
              role="img"
              aria-label={fmt(t("landing_map_aria"), {
                from: city(patient.wilaya),
                to: city(doctor.wilaya),
                km: distance,
              })}
            >
              <path
                d={ALGERIA_OUTLINE}
                className="fill-primary-soft stroke-primary/40"
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
              {WILAYA_SEATS.map((s) => (
                <circle key={s.code} cx={s.x} cy={s.y} r={5} className="fill-primary/30" />
              ))}
              {/* Teleconsultation: the record travels, not the patient. */}
              <path
                d={arcPath(from, to)}
                fill="none"
                className="stroke-gold-ink motion-safe:[animation:ml-dash_1.6s_linear_infinite]"
                strokeWidth={5}
                strokeLinecap="round"
                strokeDasharray="14 10"
              />
              <path
                d={`M${from.x} ${from.y}L${pharmacy.x} ${pharmacy.y}`}
                fill="none"
                className="stroke-terracotta-ink"
                strokeWidth={4}
                strokeDasharray="6 6"
              />
            </svg>
            {markers.map((m) => {
              const role = ROLE[m.role];
              const Icon = role.icon;
              return (
                <div
                  key={m.role}
                  aria-hidden="true"
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ left: pct(m.x, W), top: pct(m.y, H) }}
                >
                  <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-background bg-card shadow-md">
                    <span
                      className={cn(
                        "absolute inset-0 rounded-full opacity-30 motion-safe:animate-ping",
                        m.role === "doctor"
                          ? "bg-emerald"
                          : m.role === "pharmacy"
                            ? "bg-terracotta"
                            : "bg-primary",
                      )}
                    />
                    <Icon className={cn("relative h-4 w-4", role.tone)} />
                  </span>
                  <span
                    className={cn(
                      "absolute start-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-card/90 px-1.5 py-0.5 text-[11px] font-medium shadow-xs rtl:translate-x-1/2",
                      // The pharmacy sits just above the patient: its label goes on top.
                      m.role === "pharmacy" ? "bottom-full mb-1" : "top-full mt-1",
                    )}
                  >
                    {t(role.label)} · {city(m.role === "doctor" ? doctor.wilaya : patient.wilaya)}
                  </span>
                </div>
              );
            })}
          </div>
          <figcaption className="mt-3 text-center text-xs text-muted-foreground">
            <span className="font-medium">{t("landing_map_example")}.</span>{" "}
            {t("landing_map_source")}
          </figcaption>
        </figure>

        <ol className="grid gap-4">
          {JOURNEY.map((stop, i) => {
            const role = ROLE[stop.role];
            const Icon = role.icon;
            return (
              <li key={stop.role}>
                {/* Action card in a horseshoe arch (É8 signature component). */}
                <ArchFrame className="flex items-start gap-4 p-5 pt-6">
                  <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
                    <RubElHizb filled className="absolute inset-0 h-11 w-11 text-primary-soft" />
                    <Icon className={cn("relative h-5 w-5", role.tone)} aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-xs font-semibold text-muted-foreground">
                      <span className="num-ltr">{i + 1}</span> · {t(role.label)}
                    </span>
                    <span className="mt-0.5 block font-semibold">{t(role.title)}</span>
                    <span className="mt-1 block text-sm text-muted-foreground">
                      {fmt(t(role.text), { city: city(stop.wilaya) })}
                    </span>
                  </span>
                </ArchFrame>
              </li>
            );
          })}
        </ol>
      </div>

      <dl className="mx-auto mt-12 grid max-w-4xl gap-4 text-center sm:grid-cols-3">
        {[
          { value: distance, label: "landing_map_stat_distance" },
          { value: formatKm(avoidedTripKm(), lang), label: "landing_map_stat_avoided" },
          { value: String(WILAYA_SEATS.length), label: "landing_map_stat_wilayas" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-5">
            <dt className="sr-only">{t(s.label)}</dt>
            <dd className="font-display text-3xl font-semibold text-primary">
              <span className="num-ltr">{s.value}</span>
            </dd>
            <dd className="mt-1 text-sm text-muted-foreground">{t(s.label)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

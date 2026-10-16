import { useI18n } from "@/lib/i18n";
import { formatDate } from "@/lib/format";

type Point = { value: number; z: number; status: string; measured_at: string; rules: string[] };

/**
 * Levey-Jennings chart of a control material: each value as a z-score, with
 * the mean and ±1, ±2, ±3 SD lines; warnings and rejections marked. Colours
 * come from the theme tokens (light and dark).
 */
export function LeveyJennings({
  points,
  mean,
  sd,
  unit,
}: {
  points: Point[];
  mean: number;
  sd: number;
  unit: string | null;
}) {
  const { t, lang } = useI18n();
  const W = 640;
  const H = 240;
  const left = 64;
  const right = 12;
  const top = 12;
  const bottom = 28;
  const ordered = [...points].sort((a, b) => a.measured_at.localeCompare(b.measured_at)).slice(-30);
  const y = (z: number) =>
    top + ((3.5 - Math.max(-3.5, Math.min(3.5, z))) / 7) * (H - top - bottom);
  const x = (i: number) =>
    left + (ordered.length <= 1 ? 0 : (i / (ordered.length - 1)) * (W - left - right));
  const lines = [3, 2, 1, 0, -1, -2, -3];
  const fmt = (v: number) => (Math.round(v * 1000) / 1000).toString();

  return (
    <figure className="space-y-1">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full text-muted-foreground"
        role="img"
        aria-label={t("qc_chart_label")}
      >
        {lines.map((l) => (
          <g key={l}>
            <line
              x1={left}
              x2={W - right}
              y1={y(l)}
              y2={y(l)}
              stroke="currentColor"
              strokeOpacity={l === 0 ? 0.8 : Math.abs(l) === 3 ? 0.6 : 0.3}
              strokeDasharray={l === 0 ? undefined : "4 4"}
            />
            <text
              x={left - 6}
              y={y(l) + 4}
              textAnchor="end"
              fontSize="10"
              fill="currentColor"
              direction="ltr"
            >
              {l === 0 ? fmt(mean) : `${l > 0 ? "+" : "−"}${Math.abs(l)}s ${fmt(mean + l * sd)}`}
            </text>
          </g>
        ))}
        {ordered.length > 1 && (
          <polyline
            fill="none"
            stroke="var(--color-primary)"
            strokeWidth={1.5}
            points={ordered.map((p, i) => `${x(i)},${y(Number(p.z))}`).join(" ")}
          />
        )}
        {ordered.map((p, i) => (
          <circle
            key={i}
            cx={x(i)}
            cy={y(Number(p.z))}
            r={p.status === "accepted" ? 3.5 : 5}
            fill={
              p.status === "rejected"
                ? "var(--color-destructive)"
                : p.status === "warning"
                  ? "var(--color-background)"
                  : "var(--color-primary)"
            }
            stroke={p.status === "accepted" ? "none" : "var(--color-destructive)"}
            strokeWidth={2}
          >
            <title>
              {`${formatDate(p.measured_at, lang)} — ${p.value}${unit ? ` ${unit}` : ""} (z ${p.z})${p.rules.length ? ` · ${p.rules.join(", ")}` : ""}`}
            </title>
          </circle>
        ))}
        {ordered.length > 0 && (
          <>
            <text x={left} y={H - 8} fontSize="10" fill="currentColor">
              {formatDate(ordered[0].measured_at, lang)}
            </text>
            <text x={W - right} y={H - 8} fontSize="10" fill="currentColor" textAnchor="end">
              {formatDate(ordered[ordered.length - 1].measured_at, lang)}
            </text>
          </>
        )}
      </svg>
      <figcaption className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full bg-primary" /> {t("qc_st_accepted")}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full border-2 border-destructive bg-background" />{" "}
          {t("qc_st_warning")}
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block size-2.5 rounded-full bg-destructive" />{" "}
          {t("qc_st_rejected")}
        </span>
      </figcaption>
    </figure>
  );
}

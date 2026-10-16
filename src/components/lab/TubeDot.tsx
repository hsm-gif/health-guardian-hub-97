import { TUBE_COLORS, type TubeType } from "@/lib/lab/catalog-defaults";

/** A coloured dot standing for the tube cap (ISO 6710). */
export function TubeDot({ type }: { type: string }) {
  return (
    <span
      aria-hidden
      className="inline-block size-3 shrink-0 rounded-full border border-border"
      style={{ backgroundColor: TUBE_COLORS[type as TubeType] ?? TUBE_COLORS.other }}
    />
  );
}

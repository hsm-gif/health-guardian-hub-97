/**
 * Subtle Andalusian zellige tile pattern, rendered as an inline SVG <pattern>
 * tiled across the parent. Use as an absolutely-positioned decorative layer.
 *
 * Usage:
 *   <div className="relative">
 *     <ZelligePattern className="absolute inset-0 -z-10" opacity={0.06} color="#1e3a8a" />
 *     ...content
 *   </div>
 */
type Props = {
  className?: string;
  opacity?: number;
  color?: string;
  size?: number;
};

export function ZelligePattern({
  className,
  opacity = 0.06,
  color = "currentColor",
  size = 64,
}: Props) {
  const id = `zellige-${size}-${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg
      className={className}
      width="100%"
      height="100%"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ color, opacity }}
    >
      <defs>
        <pattern id={id} x="0" y="0" width={size} height={size} patternUnits="userSpaceOnUse">
          {/* 8-point star tessellation */}
          <g fill="none" stroke={color} strokeWidth="1">
            <polygon
              points={`
                ${size / 2},4
                ${size - 12},${size / 2 - 12}
                ${size - 4},${size / 2}
                ${size - 12},${size / 2 + 12}
                ${size / 2},${size - 4}
                12,${size / 2 + 12}
                4,${size / 2}
                12,${size / 2 - 12}
              `}
            />
            <polygon
              points={`
                ${size / 2},14
                ${size - 18},${size / 2 - 6}
                ${size / 2 + 6},${size / 2}
                ${size - 18},${size / 2 + 6}
                ${size / 2},${size - 14}
                18,${size / 2 + 6}
                ${size / 2 - 6},${size / 2}
                18,${size / 2 - 6}
              `}
            />
            <circle cx={size / 2} cy={size / 2} r="2" fill={color} stroke="none" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

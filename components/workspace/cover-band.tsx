/**
 * Quiet abstract cover: faint concentric "turning lines" and a chip-curl
 * spiral, drawn in SVG with theme tokens. Decorative only; no images.
 */
export function CoverBand() {
  return (
    <div aria-hidden className="relative -mx-4 mb-0 h-20 overflow-hidden border-b border-border bg-band sm:mx-0 sm:h-28 sm:rounded-xl sm:border">
      <svg className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1200 140">
        <g fill="none" stroke="var(--sl-border-strong)" strokeWidth="1">
          {Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx="980" cy="210" r={60 + i * 26} opacity={1 - i * 0.05} />
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <path key={`l${i}`} d={`M0 ${22 + i * 14} C 220 ${8 + i * 14}, 420 ${40 + i * 14}, 640 ${20 + i * 14}`} opacity={0.55 - i * 0.04} />
          ))}
        </g>
        <path
          d="M300 70 m0 0 a6 6 0 1 1 12 0 a12 12 0 1 1 -24 0 a20 20 0 1 1 40 0 a30 30 0 1 1 -60 0 a42 42 0 1 1 84 0"
          fill="none"
          stroke="var(--sl-accent)"
          strokeOpacity="0.28"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

/**
 * MoonPhaseDisc — Real-time 2D SVG lunar disc shaded by continuous astronomical phase (0..1).
 * Renders earthshine on the unlit portion, subtle mare surface detail, and hemisphere orientation.
 */
export default function MoonPhaseDisc({
  phase = 0.5,
  illumination = 50,
  phaseName = 'Moon phase',
  latitude = 0,
  size = 64,
}) {
  const cx = 32;
  const cy = 32;
  const r = 26;

  const p = ((phase % 1) + 1) % 1;
  const angle = p * 2 * Math.PI;
  const rx = Math.max(0.25, Math.abs(Math.cos(angle)) * r);

  const isNew = p <= 0.015 || p >= 0.985;
  const isFull = Math.abs(p - 0.5) <= 0.015;
  const isWaxing = p < 0.5;

  let litPath = '';
  if (isFull) {
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy + r} A ${r} ${r} 0 1 1 ${cx} ${cy - r} Z`;
  } else if (!isNew) {
    const outerSweep = isWaxing ? 1 : 0;
    const innerSweep = isWaxing ? (p < 0.25 ? 0 : 1) : (p < 0.75 ? 0 : 1);
    litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;
  }

  const southernFlip = latitude < 0 ? `rotate(180 ${cx} ${cy})` : undefined;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="shrink-0"
      role="img"
      aria-label={`${phaseName}, ${illumination}% illuminated`}
    >
      <defs>
        <clipPath id="moon-disc-clip">
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
        <radialGradient id="moon-lit-grad" cx="42%" cy="36%" r="65%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#94a3b8" />
        </radialGradient>
        <radialGradient id="moon-shadow-grad" cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#0f172a" />
        </radialGradient>
      </defs>

      {/* Subtle atmospheric moon halo scaled by illumination */}
      <circle
        cx={cx}
        cy={cy}
        r={r + 3.5}
        fill="none"
        stroke="#fef08a"
        strokeOpacity={0.08 + (illumination / 100) * 0.16}
        strokeWidth="3"
      />

      <g clipPath="url(#moon-disc-clip)" transform={southernFlip}>
        {/* Unlit earthshine hemisphere */}
        <circle cx={cx} cy={cy} r={r} fill="url(#moon-shadow-grad)" />

        {/* Illuminated hemisphere */}
        {litPath && <path d={litPath} fill="url(#moon-lit-grad)" />}

        {/* Subtle lunar maria / crater texture across the disc */}
        <g fill="#475569" fillOpacity="0.16">
          <circle cx="24" cy="23" r="5.2" />
          <circle cx="38" cy="20" r="3.6" />
          <circle cx="28" cy="34" r="6.4" />
          <circle cx="41" cy="33" r="4.1" />
          <circle cx="33" cy="44" r="3.0" />
          <circle cx="20" cy="40" r="2.2" />
        </g>
      </g>

      {/* Crisp lunar limb outline */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth="1"
      />
    </svg>
  );
}

import { useId } from 'react';

/**
 * MoonPhaseDisc — Real-time 2D SVG lunar disc shaded by continuous astronomical phase (0..1).
 * Renders earthshine on the unlit portion, subtle mare surface detail, hemisphere orientation,
 * and theme-aware contrast across both light and dark surfaces.
 */
export default function MoonPhaseDisc({
  phase = 0.5,
  illumination = 50,
  phaseName = 'Moon phase',
  latitude = 0,
  size = 64,
}) {
  const uid = useId().replace(/:/g, '');
  const clipId = `moon-disc-clip-${uid}`;
  const litGradId = `moon-lit-grad-${uid}`;
  const shadowGradId = `moon-shadow-grad-${uid}`;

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
        <clipPath id={clipId}>
          <circle cx={cx} cy={cy} r={r} />
        </clipPath>
        <radialGradient id={litGradId} cx="42%" cy="36%" r="65%">
          <stop offset="0%" stopColor="var(--moon-disc-lit-start)" />
          <stop offset="55%" stopColor="var(--moon-disc-lit-mid)" />
          <stop offset="100%" stopColor="var(--moon-disc-lit-end)" />
        </radialGradient>
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="var(--moon-disc-shadow-start)" />
          <stop offset="100%" stopColor="var(--moon-disc-shadow-end)" />
        </radialGradient>
      </defs>

      {/* Atmospheric moon halo scaled by illumination */}
      <circle
        cx={cx}
        cy={cy}
        r={r + 3.5}
        fill="none"
        stroke="var(--moon-disc-halo)"
        strokeOpacity={0.14 + (illumination / 100) * 0.24}
        strokeWidth="3"
      />

      <g clipPath={`url(#${clipId})`} transform={southernFlip}>
        {/* Unlit earthshine hemisphere */}
        <circle cx={cx} cy={cy} r={r} fill={`url(#${shadowGradId})`} />

        {/* Illuminated hemisphere */}
        {litPath && <path d={litPath} fill={`url(#${litGradId})`} />}

        {/* Subtle lunar maria / crater texture across the disc */}
        <g fill="var(--moon-disc-crater)" fillOpacity="0.20">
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
        stroke="var(--moon-disc-rim)"
        strokeWidth="1.25"
      />
    </svg>
  );
}

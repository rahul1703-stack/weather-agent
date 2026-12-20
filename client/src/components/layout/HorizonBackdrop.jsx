/**
 * HorizonBackdrop — Living skyscape backdrop synced with Sunrise & Sunset phase,
 * solar/lunar positions, and layered atmospheric forms so Liquid Glass refraction
 * and chromatic edge dispersion remain visibly crisp across all cards.
 */
export default function HorizonBackdrop({ isDay = true, ambientKey = 'clear', skyState }) {
  const skyPhase = skyState?.phase || (isDay ? 'day' : 'night');
  const sunProgress = skyState?.sun?.progress ?? 0.5;
  const sunX = 12 + sunProgress * 76;
  const sunY = 46 - Math.sin(Math.PI * sunProgress) * 30;
  const moonProgress = skyState?.moon?.progress ?? 0.42;
  const moonX = 16 + moonProgress * 68;
  const moonY = 34 - Math.sin(Math.PI * moonProgress) * 20;
  const nightAmt = skyState?.night ?? 0;

  return (
    <div
      className="horizon-backdrop"
      data-sky={ambientKey}
      data-time={isDay ? 'day' : 'night'}
      data-sky-phase={skyPhase}
      aria-hidden="true"
    >
      {/* Adaptive Sunrise-Card Sky Gradient Layers */}
      <div className="horizon-sky-layer is-dawn" />
      <div className="horizon-sky-layer is-dusk" />
      <div className="horizon-sky-layer is-night" />

      {/* Vivid Optical Sky Features Behind Liquid Glass */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <radialGradient id="hb-sun-orb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff7cc" stopOpacity="0.96" />
            <stop offset="28%" stopColor="#fbbf24" stopOpacity="0.68" />
            <stop offset="62%" stopColor="#f97316" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hb-moon-orb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.92" />
            <stop offset="35%" stopColor="#38bdf8" stopOpacity="0.46" />
            <stop offset="72%" stopColor="#818cf8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hb-ribbon-cool" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.06" />
            <stop offset="45%" stopColor="#60a5fa" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="hb-ribbon-warm" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" stopOpacity="0.44" />
            <stop offset="55%" stopColor="#fb7185" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#c084fc" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="hb-ridge-near" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1e40af" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.56" />
          </linearGradient>
        </defs>

        {/* Celestial Solar Sphere tracking live Sunrise -> Sunset curve */}
        <circle
          cx={(sunX / 100) * 1440}
          cy={(sunY / 100) * 900}
          r={260}
          fill="url(#hb-sun-orb)"
          opacity={Math.max(0.24, 1 - nightAmt * 0.78)}
        />
        <circle
          cx={(sunX / 100) * 1440}
          cy={(sunY / 100) * 900}
          r={56}
          fill="#fef3c7"
          opacity={skyState?.sun?.up ? 0.8 : 0.22}
        />

        {/* Celestial Lunar Halo & Crisp Moon Orb */}
        <circle
          cx={(moonX / 100) * 1440}
          cy={(moonY / 100) * 900}
          r={230}
          fill="url(#hb-moon-orb)"
          opacity={Math.max(0.25, nightAmt)}
        />
        <circle
          cx={(moonX / 100) * 1440}
          cy={(moonY / 100) * 900}
          r={38}
          fill="#e0f2fe"
          opacity={0.18 + nightAmt * 0.55}
        />

        {/* Crisp Luminous Sky Ribbons Positioned Behind Cards for Refraction Contrast */}
        <path
          d="M-60 210 Q 380 120 760 240 T 1520 190 L 1520 340 Q 1080 390 660 295 T -60 320 Z"
          fill="url(#hb-ribbon-cool)"
        />
        <path
          d="M-40 430 Q 360 340 780 450 T 1500 390 L 1500 545 Q 1040 585 620 495 T -40 520 Z"
          fill="url(#hb-ribbon-warm)"
          opacity={0.55 + (skyState?.dawn ?? 0) * 0.35 + (skyState?.dusk ?? 0) * 0.35}
        />

        {/* Crisp Horizon Arcs & Mountain Silhouettes */}
        <path
          d="M0 735 Q 320 620 680 695 T 1440 675"
          fill="none"
          stroke="#93c5fd"
          strokeOpacity="0.34"
          strokeWidth="2.5"
        />
        <path
          d="M0 770 Q 260 650 540 725 T 1060 700 T 1440 745 L 1440 900 L 0 900 Z"
          fill="url(#hb-ridge-near)"
          opacity="0.58"
        />
        <path
          d="M0 830 Q 340 735 720 800 T 1440 790 L 1440 900 L 0 900 Z"
          fill="url(#hb-ridge-near)"
          opacity="0.76"
        />
      </svg>
    </div>
  );
}

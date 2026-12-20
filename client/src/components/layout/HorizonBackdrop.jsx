/**
 * HorizonBackdrop — Colorful, detailed atmospheric skyscape synced with the
 * Sunrise & Sunset adaptive scheme so LiquidGlass edge displacement visibly
 * bends shapes, clouds, orbs, and horizon contours behind every card.
 */
export default function HorizonBackdrop({ isDay = true, ambientKey = 'clear', skyState }) {
  const skyPhase = skyState?.phase || (isDay ? 'day' : 'night');
  const sunProgress = skyState?.sun?.progress ?? 0.5;
  const sunX = 12 + sunProgress * 76;
  const sunY = 42 - Math.sin(Math.PI * sunProgress) * 26;
  const moonProgress = skyState?.moon?.progress ?? 0.42;
  const moonX = 16 + moonProgress * 68;
  const moonY = 30 - Math.sin(Math.PI * moonProgress) * 18;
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

      {/* Vivid Detailed Skyscape Shapes Behind Every LiquidGlass Card */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        <defs>
          <radialGradient id="hb-sun-orb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fff7cc" stopOpacity="1" />
            <stop offset="28%" stopColor="#f59e0b" stopOpacity="0.88" />
            <stop offset="62%" stopColor="#ec4899" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hb-moon-orb" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.98" />
            <stop offset="32%" stopColor="#0ea5e9" stopOpacity="0.72" />
            <stop offset="68%" stopColor="#6366f1" stopOpacity="0.38" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hb-ribbon-cool" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.62" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.74" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0.58" />
          </linearGradient>
          <linearGradient id="hb-ribbon-warm" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.68" />
            <stop offset="52%" stopColor="#ec4899" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.48" />
          </linearGradient>
          <linearGradient id="hb-ribbon-emerald" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.52" />
            <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.58" />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0.48" />
          </linearGradient>
          <linearGradient id="hb-ridge-near" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.56" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0.76" />
          </linearGradient>
        </defs>

        {/* Celestial Solar & Lunar Spheres */}
        <circle
          cx={(sunX / 100) * 1440}
          cy={(sunY / 100) * 900}
          r={245}
          fill="url(#hb-sun-orb)"
          opacity={Math.max(0.45, 1 - nightAmt * 0.55)}
        />
        <circle
          cx={(sunX / 100) * 1440}
          cy={(sunY / 100) * 900}
          r={64}
          fill="#fde047"
          opacity={skyState?.sun?.up ? 0.96 : 0.48}
        />

        <circle
          cx={(moonX / 100) * 1440}
          cy={(moonY / 100) * 900}
          r={230}
          fill="url(#hb-moon-orb)"
          opacity={Math.max(0.5, nightAmt)}
        />
        <circle
          cx={(moonX / 100) * 1440}
          cy={(moonY / 100) * 900}
          r={48}
          fill="#bae6fd"
          opacity={0.45 + nightAmt * 0.52}
        />

        {/* Crisp Diagonal Sunbeams / Aurora Bands Spanning Behind Card Bezels */}
        <polygon points="0,40 480,0 760,900 180,900" fill="url(#hb-ribbon-cool)" opacity="0.34" />
        <polygon points="860,0 1380,0 1120,900 580,900" fill="url(#hb-ribbon-warm)" opacity="0.30" />

        {/* Crisp Curved Sky Ribbons Across Upper, Mid, and Lower Viewport */}
        <path
          d="M-60 95 Q 320 20 720 135 T 1520 85 L 1520 220 Q 1080 285 680 185 T -60 205 Z"
          fill="url(#hb-ribbon-cool)"
        />
        <path
          d="M-60 295 Q 380 205 760 325 T 1520 275 L 1520 420 Q 1040 465 620 385 T -60 400 Z"
          fill="url(#hb-ribbon-warm)"
        />
        <path
          d="M-40 500 Q 360 420 780 530 T 1500 475 L 1500 620 Q 1040 660 620 570 T -40 595 Z"
          fill="url(#hb-ribbon-emerald)"
        />

        {/* Crisp High-Contrast Contour Lines Behind Card Rounded Edges */}
        <g fill="none" strokeWidth="3">
          <path d="M-40 64 Q 360 140 740 48 T 1500 95" stroke="#ffffff" strokeOpacity="0.45" />
          <path d="M-40 160 Q 420 65 880 185 T 1500 130" stroke="#fde047" strokeOpacity="0.72" />
          <path d="M-40 260 Q 460 340 920 230 T 1500 280" stroke="#38bdf8" strokeOpacity="0.68" />
          <path d="M-40 355 Q 420 265 880 385 T 1500 325" stroke="#7dd3fc" strokeOpacity="0.74" />
          <path d="M-40 460 Q 400 545 860 440 T 1500 485" stroke="#fb923c" strokeOpacity="0.65" />
          <path d="M-40 555 Q 420 465 880 585 T 1500 520" stroke="#f472b6" strokeOpacity="0.68" />
          <path d="M0 730 Q 320 615 680 690 T 1440 670" stroke="#93c5fd" strokeOpacity="0.72" />
        </g>

        {/* Crisp Distant Mountain Silhouettes */}
        <path
          d="M0 765 Q 260 645 540 720 T 1060 695 T 1440 740 L 1440 900 L 0 900 Z"
          fill="url(#hb-ridge-near)"
          opacity="0.72"
        />
        <path
          d="M0 830 Q 340 735 720 800 T 1440 790 L 1440 900 L 0 900 Z"
          fill="url(#hb-ridge-near)"
          opacity="0.86"
        />
      </svg>
    </div>
  );
}

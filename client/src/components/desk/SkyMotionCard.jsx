import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { LuMoon } from 'react-icons/lu';
import MoonPhaseDisc from './MoonPhaseDisc';
import {
  HORIZON_Y,
  MOON_ARC_PATH,
  SUN_ARC_PATH,
  computeSkyState,
  travel,
} from '../../utils/skyMotion';

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

const lerp = (from, to, t) => from + (to - from) * t;

function setArcDraw(pathEl, fraction, visible = true) {
  if (!pathEl) return;
  if (!visible || fraction <= 0) {
    pathEl.style.opacity = '0';
    pathEl.style.strokeDashoffset = '1';
    return;
  }
  pathEl.style.opacity = '1';
  pathEl.style.strokeDashoffset = String(1 - fraction);
}

function positionBodyOnCurve(curveClone, iconEl, progress, opacity) {
  if (!curveClone || !iconEl) return;
  const totalLen = curveClone.getTotalLength();
  const { x, y } = curveClone.getPointAtLength(totalLen * Math.min(1, Math.max(0, progress)));
  iconEl.setAttribute('transform', `translate(${x} ${y})`);
  iconEl.style.opacity = String(opacity);
}

function formatCountdown(targetIso, nowMs) {
  if (!targetIso) return null;
  const diffMin = Math.round((new Date(targetIso).getTime() - nowMs) / 60000);
  if (diffMin <= 0 || Number.isNaN(diffMin)) return null;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * SkyMotionCard — Dynamic Sun & Moon arc motion synced with weather and marine
 * API telemetry, paired with an extended Lunar Phase & Horizon telemetry strip.
 */
export default function SkyMotionCard({ sunrise, sunset, moon, timezone, nowMs }) {
  const uid = useId().replace(/:/g, '');
  const goldId = `sky-gold-${uid}`;
  const sunlightId = `sky-sunlight-${uid}`;
  const moonlightId = `sky-moonlight-${uid}`;

  const stageRef = useRef(null);
  const solarRef = useRef(null);
  const lunarRef = useRef(null);
  const trailRef = useRef(null);
  const sunRef = useRef(null);
  const moonRef = useRef(null);
  const frameRef = useRef(0);
  const solarCloneRef = useRef(null);
  const lunarCloneRef = useRef(null);
  const positionRef = useRef({ sun: 0, moon: 0, sunAlpha: 0, moonAlpha: 0 });
  const hasPlayedEntranceRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Build immutable detached path geometry once for smooth getPointAtLength sampling
  useEffect(() => {
    if (solarRef.current) solarCloneRef.current = solarRef.current.cloneNode();
    if (lunarRef.current) lunarCloneRef.current = lunarRef.current.cloneNode();
  }, []);

  // Trigger entrance reveal once the sky stage enters the viewport
  useEffect(() => {
    if (ready) return undefined;
    const node = stageRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setReady(true));
      return () => cancelAnimationFrame(id);
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReady(true);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready]);

  const skyState = useMemo(
    () =>
      computeSkyState({
        sunrise,
        sunset,
        moonrise: moon?.moonrise,
        moonset: moon?.moonset,
        now: new Date(nowMs),
        timeZone: timezone,
      }),
    [sunrise, sunset, moon?.moonrise, moon?.moonset, timezone, nowMs]
  );

  // Animate Sun & Moon curves + markers smoothly whenever live API data or clock updates
  useEffect(() => {
    if (!ready) return undefined;

    cancelAnimationFrame(frameRef.current);

    const isEntrance = !hasPlayedEntranceRef.current;
    hasPlayedEntranceRef.current = true;

    const to = {
      sun: skyState.sun.available ? skyState.sun.progress : 0,
      moon: skyState.moon.available ? skyState.moon.progress : 0,
      sunAlpha: skyState.sun.available
        ? skyState.sun.up
          ? 1
          : skyState.sun.progress === 1
            ? 0.35
            : 0
        : 0,
      moonAlpha: skyState.moon.available && skyState.moon.up ? 1 : 0,
    };

    const from = isEntrance ? { sun: 0, moon: 0, sunAlpha: 0, moonAlpha: 0 } : positionRef.current;
    const start = performance.now();
    const delay = isEntrance ? 1100 : 0;
    const duration = isEntrance ? 1900 : 650;

    const solarCurve = solarCloneRef.current || solarRef.current;
    const lunarCurve = lunarCloneRef.current || lunarRef.current;

    const tick = (timestamp) => {
      const elapsed = reducedMotion ? delay + duration : Math.max(0, timestamp - start);
      const arcsFraction = delay > 0 && elapsed < delay ? 1 - (1 - elapsed / delay) ** 3 : 1;
      const t = travel((elapsed - delay) / Math.max(1, duration));

      const p = {
        sun: lerp(from.sun, to.sun, t),
        moon: lerp(from.moon, to.moon, t),
        sunAlpha: lerp(from.sunAlpha, to.sunAlpha, Math.min(1, t * 3)),
        moonAlpha: lerp(from.moonAlpha, to.moonAlpha, Math.min(1, t * 2)),
      };
      positionRef.current = p;

      setArcDraw(solarRef.current, arcsFraction, skyState.sun.available);
      setArcDraw(lunarRef.current, arcsFraction, skyState.moon.available);
      setArcDraw(trailRef.current, p.sun, skyState.sun.available);

      positionBodyOnCurve(solarCurve, sunRef.current, p.sun, p.sunAlpha);
      positionBodyOnCurve(lunarCurve, moonRef.current, p.moon, p.moonAlpha);

      if (sunRef.current) {
        const light = Math.sin(Math.PI * p.sun);
        sunRef.current.style.color = `rgb(${255 - 8 * light} ${136 + 61 * light} ${30 + 13 * light})`;
      }

      if (elapsed < delay + duration) {
        frameRef.current = requestAnimationFrame(tick);
      }
    };

    tick(start);
    return () => cancelAnimationFrame(frameRef.current);
  }, [ready, reducedMotion, skyState]);

  const riseMs = moon?.moonrise ? new Date(moon.moonrise).getTime() : null;
  const setMs = moon?.moonset ? new Date(moon.moonset).getTime() : null;
  const isMoonUp =
    riseMs != null && setMs != null && riseMs < setMs
      ? nowMs >= riseMs && nowMs < setMs
      : Boolean(moon?.isUp);
  const moonCountdown = isMoonUp
    ? formatCountdown(moon?.moonset, nowMs)
    : formatCountdown(moon?.moonrise, nowMs);

  const eventItems = [
    { label: 'Sunrise', value: skyState.labels.sunrise },
    { label: 'Sunset', value: skyState.labels.sunset },
    { label: 'Moonrise', value: skyState.labels.moonrise },
    { label: 'Moonset', value: skyState.labels.moonset },
  ];

  const lunarStroke = `color-mix(in srgb, #2f4f85, #aac4eb ${Math.round(skyState.night * 100)}%)`;

  return (
    <div className="sky-motion-shell">
      {/* Main Animated Sky Canvas synced to API telemetry */}
      <div
        ref={stageRef}
        className={`sky-motion-stage p-4 sm:p-5 ${ready ? 'is-ready' : ''} ${ready && !reducedMotion ? 'is-enter' : ''}`}
      >
        <div className="sky-layer is-dawn" style={{ opacity: skyState.dawn }} />
        <div className="sky-layer is-dusk" style={{ opacity: skyState.dusk }} />
        <div className="sky-layer is-night" style={{ opacity: skyState.night }} />

        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-medium tracking-tight text-white">
            Sunrise &amp; sunset
          </h3>
          <span className="text-xs font-medium text-white/80 tabular-nums">
            {skyState.nowLabel}
          </span>
        </div>

        {/* Dual Sun & Moon Horizon SVG */}
        <svg
          viewBox="0 0 1000 260"
          className="sky-arc-svg block w-full overflow-visible mt-4 mb-3"
          role="img"
          aria-label={`Sun is ${skyState.sun.up ? 'up' : 'down'}. Sunrise ${skyState.labels.sunrise}, sunset ${skyState.labels.sunset}. Moon is ${skyState.moon.up ? 'up' : 'down'}. Moonrise ${skyState.labels.moonrise}, moonset ${skyState.labels.moonset}.`}
        >
          <defs>
            <linearGradient id={goldId}>
              <stop stopColor="#f5c93a" stopOpacity="0.24" />
              <stop offset="0.28" stopColor="#f5c93a" />
              <stop offset="0.6" stopColor="#ffe9a0" />
            </linearGradient>
            <radialGradient id={sunlightId}>
              <stop stopColor="#ffee94" stopOpacity="0.94" />
              <stop offset="0.68" stopColor="#ffdc59" stopOpacity="0.44" />
              <stop offset="1" stopColor="#ffdb6a" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={moonlightId}>
              <stop stopColor="white" stopOpacity="0.6" />
              <stop offset="1" stopColor="#c6e5ff" stopOpacity="0" />
            </radialGradient>
          </defs>

          <path d={`M0 ${HORIZON_Y}H1000`} stroke="white" strokeOpacity="0.38" strokeWidth="2" />

          <g fill="none" strokeWidth="7" strokeLinecap="round" strokeDasharray="1" strokeDashoffset="1">
            <path
              ref={lunarRef}
              d={MOON_ARC_PATH}
              pathLength="1"
              className="sky-lunar-arc"
              stroke={lunarStroke}
              strokeOpacity="0.58"
            />
            <path
              ref={solarRef}
              d={SUN_ARC_PATH}
              pathLength="1"
              stroke="white"
              strokeOpacity="0.32"
            />
            <path
              ref={trailRef}
              d={SUN_ARC_PATH}
              pathLength="1"
              stroke={`url(#${goldId})`}
            />
          </g>

          <g ref={moonRef} opacity="0">
            <circle r="37" fill="white" fillOpacity="0.14" />
            <circle className="sky-halo sky-moon-halo" r="51" fill={`url(#${moonlightId})`} />
            <path fill="white" d="M-5 -21 A22 22 0 1 0 21 6 A19 19 0 0 1 -5 -21Z" />
          </g>

          <g ref={sunRef} opacity="0">
            <circle className="sky-halo" r="66" fill={`url(#${sunlightId})`} />
            <circle r="49" fill="#ffe58b" fillOpacity="0.14" />
            <circle r="21.5" fill="currentColor" />
            <g className="sky-rays" stroke="currentColor" strokeLinecap="round" strokeWidth="6">
              {RAY_ANGLES.map((deg) => (
                <path key={deg} transform={`rotate(${deg})`} d="M0 -30v-10" />
              ))}
            </g>
          </g>
        </svg>

        {/* 2x2 Astronomical Events Grid */}
        <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 text-xs sm:text-sm tabular-nums">
          {eventItems.map((item, i) => (
            <div
              key={item.label}
              className={`flex items-baseline gap-2 ${i % 2 === 1 ? 'justify-end' : 'justify-start'}`}
            >
              <span className="text-white/65">{item.label}</span>
              <time
                className="sky-event-time font-semibold text-base sm:text-lg text-white"
                style={{ '--i': i }}
              >
                {item.value}
              </time>
            </div>
          ))}
        </div>
      </div>

      {/* Extended Lunar Phase & Horizon Telemetry Strip */}
      <div className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {moon ? (
            <MoonPhaseDisc
              phase={moon.phase}
              illumination={moon.illumination}
              phaseName={moon.phaseName}
              latitude={moon.latitude ?? 0}
              size={52}
            />
          ) : (
            <div
              className="w-[52px] h-[52px] rounded-full flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-tertiary)',
              }}
              aria-hidden="true"
            >
              <LuMoon size={20} />
            </div>
          )}

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-tertiary)' }}>
              <LuMoon size={12} aria-hidden="true" />
              <span>Lunar cycle</span>
            </div>
            <div className="text-sm sm:text-base font-semibold tabular-nums mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
              {moon ? `${moon.illumination}% illuminated` : 'Loading lunar telemetry'}
            </div>
            <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
              {moon
                ? `${moon.phaseName}${moon.ageDays != null ? ` · ${moon.ageDays}d` : ''}${moon.nextFullMoon ? ` · Full ${moon.nextFullMoon}` : ''}`
                : 'Calculating lunar phase'}
            </div>
          </div>
        </div>

        <div className="flex flex-col items-end gap-1 shrink-0">
          <span
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border tabular-nums"
            style={{
              backgroundColor: isMoonUp ? 'rgba(56, 189, 248, 0.12)' : 'var(--pill-bg)',
              borderColor: isMoonUp ? 'rgba(56, 189, 248, 0.30)' : 'var(--border-hairline)',
              color: isMoonUp ? 'var(--accent-cyan)' : 'var(--text-secondary)',
            }}
          >
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{ backgroundColor: isMoonUp ? 'var(--accent-cyan)' : 'var(--text-tertiary)' }}
            />
            {isMoonUp
              ? `Above horizon${moon?.altitudeDeg != null ? ` · ${Math.round(moon.altitudeDeg)}°` : ''}`
              : moonCountdown
                ? `Rises in ${moonCountdown}`
                : 'Below horizon'}
          </span>

          {isMoonUp && moonCountdown && (
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
              Sets in {moonCountdown}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { LuChevronDown, LuClock, LuMoon, LuRotateCcw } from 'react-icons/lu';
import MoonPhaseDisc from './MoonPhaseDisc';
import {
  HORIZON_Y,
  MOON_ARC_PATH,
  SUN_ARC_PATH,
  clockTime,
  computeSkyState,
  minutes,
  toWallClockHHmm,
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
 * SkyMotionCard — Dynamic animated Sun & Moon trajectory stage ported from
 * Sunrise-card, seamlessly paired with an extended Lunar Phase & Time Scrub footer.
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
  const prevEntranceKeyRef = useRef(0);
  const isScrubbingRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [enterCount, setEnterCount] = useState(0);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [previewMinutes, setPreviewMinutes] = useState(null);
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
      setReady(true);
      setEnterCount((c) => c + 1);
      return undefined;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReady(true);
        setEnterCount((c) => c + 1);
        observer.disconnect();
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ready]);

  const skyState = useMemo(() => {
    const isPreview = previewMinutes != null;
    const riseInput = isPreview ? toWallClockHHmm(sunrise, timezone) : sunrise;
    const setInput = isPreview ? toWallClockHHmm(sunset, timezone) : sunset;
    const moonriseInput = isPreview ? toWallClockHHmm(moon?.moonrise, timezone) : moon?.moonrise;
    const moonsetInput = isPreview ? toWallClockHHmm(moon?.moonset, timezone) : moon?.moonset;
    const nowInput = isPreview ? clockTime(previewMinutes) : new Date(nowMs);

    return computeSkyState({
      sunrise: riseInput,
      sunset: setInput,
      moonrise: moonriseInput,
      moonset: moonsetInput,
      now: nowInput,
      timeZone: timezone,
    });
  }, [sunrise, sunset, moon?.moonrise, moon?.moonset, timezone, previewMinutes, nowMs]);

  const presets = useMemo(() => {
    let riseMin = 390; // 06:30 fallback
    let setMin = 1080; // 18:00 fallback
    try {
      if (sunrise) riseMin = minutes(sunrise, timezone);
      if (sunset) setMin = minutes(sunset, timezone);
    } catch {
      // Fallback presets stay valid
    }
    const noonMin = Math.round((riseMin + setMin) / 2);
    const nightMin = (setMin + 150) % 1440;
    return [
      { id: 'dawn', label: 'Dawn', min: riseMin },
      { id: 'noon', label: 'Noon', min: noonMin },
      { id: 'dusk', label: 'Dusk', min: setMin },
      { id: 'night', label: 'Night', min: nightMin },
    ];
  }, [sunrise, sunset, timezone]);

  // Animate Sun & Moon curves + markers cleanly via requestAnimationFrame
  useEffect(() => {
    if (!ready) return undefined;

    cancelAnimationFrame(frameRef.current);

    const isEntrance = enterCount !== prevEntranceKeyRef.current;
    prevEntranceKeyRef.current = enterCount;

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
    const duration = isEntrance ? 1900 : isScrubbingRef.current ? 75 : 650;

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
  }, [ready, enterCount, reducedMotion, skyState]);

  const handleReplay = useCallback(() => {
    positionRef.current = { sun: 0, moon: 0, sunAlpha: 0, moonAlpha: 0 };
    if (!ready) setReady(true);
    setEnterCount((c) => c + 1);
  }, [ready]);

  const handleSelectPreset = useCallback((min) => {
    isScrubbingRef.current = false;
    setPreviewMinutes(min);
  }, []);

  const isPreview = previewMinutes != null;
  const activeTimeMinutes = isPreview ? previewMinutes : minutes(new Date(nowMs), timezone);

  // Live vs preview lunar status for the extended footer strip
  const riseMs = moon?.moonrise ? new Date(moon.moonrise).getTime() : null;
  const setMs = moon?.moonset ? new Date(moon.moonset).getTime() : null;
  const liveMoonUp =
    riseMs != null && setMs != null && riseMs < setMs
      ? nowMs >= riseMs && nowMs < setMs
      : Boolean(moon?.isUp);
  const shownMoonUp = isPreview ? skyState.moon.up : liveMoonUp;
  const moonCountdown = !isPreview
    ? liveMoonUp
      ? formatCountdown(moon?.moonset, nowMs)
      : formatCountdown(moon?.moonrise, nowMs)
    : null;

  const eventItems = [
    { label: 'Sunrise', value: skyState.labels.sunrise },
    { label: 'Sunset', value: skyState.labels.sunset },
    { label: 'Moonrise', value: skyState.labels.moonrise },
    { label: 'Moonset', value: skyState.labels.moonset },
  ];

  const lunarStroke = `color-mix(in srgb, #2f4f85, #aac4eb ${Math.round(skyState.night * 100)}%)`;

  return (
    <div className="sky-motion-shell">
      {/* Main Animated Sky Canvas */}
      <div
        ref={stageRef}
        className={`sky-motion-stage p-4 sm:p-5 ${ready ? 'is-ready' : ''} ${enterCount > 0 && !reducedMotion ? 'is-enter' : ''}`}
      >
        <div className="sky-layer is-dawn" style={{ opacity: skyState.dawn }} />
        <div className="sky-layer is-dusk" style={{ opacity: skyState.dusk }} />
        <div className="sky-layer is-night" style={{ opacity: skyState.night }} />

        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm sm:text-base font-medium tracking-tight text-white">
            Sunrise &amp; sunset
          </h3>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center justify-center w-7 h-7 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-white transition-colors"
              title="Replay sky arc animation"
              aria-label="Replay sky arc animation"
            >
              <LuRotateCcw size={13} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setControlsOpen((v) => !v)}
              aria-expanded={controlsOpen}
              aria-controls={`sky-preview-${uid}`}
              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-xs font-medium text-white tabular-nums transition-colors"
              title="Scrub time of day"
            >
              <LuClock size={12} aria-hidden="true" />
              <span>{isPreview ? `Preview ${skyState.nowLabel}` : `Live ${skyState.nowLabel}`}</span>
              <LuChevronDown
                size={12}
                className={`transition-transform duration-200 ${controlsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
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

      {/* Extended Lower Space: Time Scrubber (when opened) + Lunar Phase Disc & Horizon Telemetry */}
      <div className="p-3.5 sm:p-4 flex flex-col gap-3">
        {controlsOpen && (
          <div
            id={`sky-preview-${uid}`}
            className="p-3 rounded-xl border flex flex-col gap-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                Sky time simulation
              </span>
              <span className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {clockTime(activeTimeMinutes)}
                {timezone ? ` · ${timezone.split('/').pop()?.replace(/_/g, ' ')}` : ''}
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={1439}
              value={activeTimeMinutes}
              onPointerDown={() => {
                isScrubbingRef.current = true;
              }}
              onPointerUp={() => {
                isScrubbingRef.current = false;
              }}
              onChange={(e) => {
                isScrubbingRef.current = true;
                setPreviewMinutes(Number(e.target.value));
              }}
              aria-label="Preview time of day"
              className="w-full accent-sky-500 cursor-pointer"
            />

            <div className="grid grid-cols-5 gap-1.5">
              {presets.map((p) => {
                const isActive = isPreview && Math.abs(previewMinutes - p.min) <= 5;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p.min)}
                    className="py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-colors"
                    style={{
                      backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--pill-bg)',
                      borderColor: isActive ? 'var(--accent-border)' : 'var(--border-hairline)',
                      color: isActive ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  isScrubbingRef.current = false;
                  setPreviewMinutes(null);
                }}
                className="py-1.5 px-2 rounded-lg text-[11px] font-medium border transition-colors"
                style={{
                  backgroundColor: !isPreview ? 'var(--accent-soft)' : 'var(--pill-bg)',
                  borderColor: !isPreview ? 'var(--accent-border)' : 'var(--border-hairline)',
                  color: !isPreview ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                Live
              </button>
            </div>
          </div>
        )}

        {/* Extended Lunar Illumination & Horizon Strip */}
        <div className="flex items-center justify-between gap-3">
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
                backgroundColor: shownMoonUp ? 'rgba(56, 189, 248, 0.12)' : 'var(--pill-bg)',
                borderColor: shownMoonUp ? 'rgba(56, 189, 248, 0.30)' : 'var(--border-hairline)',
                color: shownMoonUp ? 'var(--accent-cyan)' : 'var(--text-secondary)',
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: shownMoonUp ? 'var(--accent-cyan)' : 'var(--text-tertiary)' }}
              />
              {shownMoonUp
                ? `Above horizon${!isPreview && moon?.altitudeDeg != null ? ` · ${Math.round(moon.altitudeDeg)}°` : ''}`
                : moonCountdown
                  ? `Rises in ${moonCountdown}`
                  : 'Below horizon'}
            </span>

            {!isPreview && shownMoonUp && moonCountdown && (
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-tertiary)' }}>
                Sets in {moonCountdown}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

import { memo, useEffect, useRef } from 'react';
import '../background/sunrise-sunset-open.js';
import { clockTime, toWallClockHHmm } from '../../utils/skyMotion';

function toValidDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d : null;
}

/**
 * HorizonBackdrop — Full-viewport animated weather & astronomical sky layer
 * powered by `<sunrise-sunset-open>` (WebM sky films, WebP photography, terrain,
 * sun/moon arcs, starfield, and canvas rain/snow/lightning), synced live with
 * SkyGuard's telemetry and Light/Dark readability scrims.
 */
function HorizonBackdrop({
  isDay = true,
  ambientKey = 'clear',
  skyState,
  skyCondition = 'clear',
  sunrise,
  sunset,
  moonrise,
  moonset,
  moonPhase = 0.25,
  timezone,
  skyTimeMinutes = null,
  nowMs,
}) {
  const skyRef = useRef(null);
  const skyPhase = skyState?.phase || (isDay ? 'day' : 'night');

  useEffect(() => {
    const el = skyRef.current;
    if (!el) return;

    const isScrubbed = skyTimeMinutes != null;
    const riseStr = toWallClockHHmm(sunrise, timezone) || '06:00';
    const setStr = toWallClockHHmm(sunset, timezone) || '18:00';

    const riseDate = !isScrubbed ? toValidDate(moonrise) : null;
    const setDate = !isScrubbed ? toValidDate(moonset) : null;
    const validDatedMoon = Boolean(riseDate && setDate && setDate > riseDate);

    const moonriseProp = validDatedMoon ? riseDate : (toWallClockHHmm(moonrise, timezone) || '11:06');
    const moonsetProp = validDatedMoon ? setDate : (toWallClockHHmm(moonset, timezone) || '23:08');
    const nowProp = isScrubbed ? clockTime(skyTimeMinutes) : new Date(nowMs || Date.now());

    el.props = {
      sunrise: riseStr,
      sunset: setStr,
      moonrise: moonriseProp,
      moonset: moonsetProp,
      now: nowProp,
      timeZone: timezone || undefined,
      weather: skyCondition || 'clear',
      moonPhase: Number.isFinite(moonPhase) ? moonPhase : 0.25,
    };
  }, [skyCondition, sunrise, sunset, moonrise, moonset, moonPhase, timezone, skyTimeMinutes, nowMs]);

  return (
    <div
      className="horizon-backdrop"
      data-sky={ambientKey}
      data-time={isDay ? 'day' : 'night'}
      data-sky-phase={skyPhase}
      data-weather-scene={skyCondition}
      aria-hidden="true"
    >
      <sunrise-sunset-open
        ref={skyRef}
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      <div className="horizon-readability-scrim" />
    </div>
  );
}

export default memo(HorizonBackdrop);

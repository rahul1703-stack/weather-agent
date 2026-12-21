export const HORIZON_Y = 226;

export function arc(left, right, height) {
  const half = (right - left) / 2;
  const mid = left + half;
  const top = HORIZON_Y - height;
  const shoulder = half * 0.43;
  return `M${left} ${HORIZON_Y} C${left + shoulder} ${HORIZON_Y - height * 0.15} ${mid - shoulder} ${top} ${mid} ${top} S${right - shoulder} ${HORIZON_Y - height * 0.15} ${right} ${HORIZON_Y}`;
}

export const SUN_ARC_PATH = arc(58, 770, 167);
export const MOON_ARC_PATH = arc(566, 944, 110);

const clamp = (p) => Math.min(1, Math.max(0, p));

/**
 * Extract 24-hour "HH:mm" wall-clock string from:
 * - "HH:mm"
 * - Open-Meteo local wall string "YYYY-MM-DDTHH:mm" (without Z/offset)
 * - Full ISO string with Z/offset or Date object (formatted in target IANA timeZone)
 */
export function toWallClockHHmm(value, timeZone) {
  if (!value) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(trimmed)) {
      return trimmed;
    }
    // Open-Meteo daily.sunrise / daily.sunset without offset: "2026-12-20T06:34"
    const localIsoMatch = trimmed.match(/^\d{4}-\d{2}-\d{2}T(\d{2}):(\d{2})(?::\d{2})?$/);
    if (localIsoMatch) {
      return `${localIsoMatch[1]}:${localIsoMatch[2]}`;
    }
  }

  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  if (!timeZone) {
    return clockTime(date.getHours() * 60 + date.getMinutes());
  }

  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date);
    const [hhRaw, mmRaw] = formatted.split(':');
    const hh = hhRaw === '24' ? '00' : hhRaw;
    return `${hh}:${mmRaw}`;
  } catch {
    return clockTime(date.getHours() * 60 + date.getMinutes());
  }
}

export function minutes(value, timeZone) {
  const hhmm = toWallClockHHmm(value, timeZone);
  if (!hhmm || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
    throw new RangeError(`Expected valid Date or 24-hour time (HH:mm), received: ${String(value)}`);
  }
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

export function clockTime(totalMinutes) {
  const wrapped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  return [Math.floor(wrapped / 60), wrapped % 60].map((n) => String(n).padStart(2, '0')).join(':');
}

function interval(start, end, time) {
  if (end < start) {
    if (time <= end) time += 1440;
    end += 1440;
  }
  const progress = end === start ? 0 : clamp((time - start) / (end - start));
  return { progress, up: time >= start && time < end };
}

function toTimestampDate(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value === 'string' && /(Z|[+-]\d{2}:?\d{2})$/i.test(value.trim())) {
    const d = new Date(value);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  return null;
}

function bodyPhase(rise, set, now, timeZone) {
  if (!rise || !set) {
    return { progress: 0, up: false, available: false };
  }
  const riseDate = toTimestampDate(rise);
  const setDate = toTimestampDate(set);
  const nowDate = toTimestampDate(now);
  if (riseDate && setDate && nowDate && setDate > riseDate) {
    return { ...interval(+riseDate, +setDate, +nowDate), available: true };
  }
  return { ...interval(minutes(rise, timeZone), minutes(set, timeZone), minutes(now, timeZone)), available: true };
}

/**
 * Compute continuous solar & lunar progress plus dawn/dusk/night sky weights.
 * Gracefully degrades when lunar rise/set times are temporarily unavailable.
 */
export function computeSkyState({ sunrise, sunset, moonrise, moonset, now = new Date(), timeZone }) {
  const timeMin = minutes(now, timeZone);

  const sun = bodyPhase(sunrise, sunset, now, timeZone);
  const moon = bodyPhase(moonrise, moonset, now, timeZone);

  const riseMin = sunrise ? minutes(sunrise, timeZone) : 360;
  const setMin = sunset ? minutes(sunset, timeZone) : 1080;

  // Blend through twilight for 90 minutes on either side of sunrise and sunset.
  const distance = (eventMin) => Math.min(Math.abs(timeMin - eventMin), 1440 - Math.abs(timeMin - eventMin));
  const dawn = clamp(1 - distance(riseMin) / 90);
  const dusk = clamp(1 - distance(setMin) / 90);
  const night = sun.up ? 0 : 1 - Math.max(dawn, dusk);

  return {
    sun,
    moon,
    dawn,
    dusk,
    night,
    phase: night >= 0.45 ? 'night' : dawn >= dusk && dawn > 0.2 ? 'dawn' : dusk > dawn && dusk > 0.2 ? 'dusk' : 'day',
    nowLabel: clockTime(timeMin),
    labels: {
      sunrise: sunrise ? toWallClockHHmm(sunrise, timeZone) : '--:--',
      sunset: sunset ? toWallClockHHmm(sunset, timeZone) : '--:--',
      moonrise: moonrise ? toWallClockHHmm(moonrise, timeZone) : '--:--',
      moonset: moonset ? toWallClockHHmm(moonset, timeZone) : '--:--',
    },
  };
}

/**
 * Derive dynamic Sunrise / Solar Noon / Sunset / Night minute presets from API times.
 */
export function getSkyPresets(sunrise, sunset, timeZone) {
  let riseMin = 390;
  let setMin = 1080;
  try {
    if (sunrise) riseMin = minutes(sunrise, timeZone);
    if (sunset) setMin = minutes(sunset, timeZone);
  } catch {
    // Keep sensible defaults while loading
  }
  const span = setMin >= riseMin ? setMin - riseMin : setMin + 1440 - riseMin;
  const noonMin = Math.round(riseMin + span / 2) % 1440;
  const nightMin = (setMin + 150) % 1440;
  return [
    { id: 'dawn', label: 'Sunrise', min: riseMin },
    { id: 'noon', label: 'Noon', min: noonMin },
    { id: 'dusk', label: 'Sunset', min: setMin },
    { id: 'night', label: 'Night', min: nightMin },
  ];
}

/**
 * Invert x to evaluate cubic-bezier(0.22, 1, 0.36, 1) ease-out curve.
 */
export function travel(progress) {
  const x = clamp(progress);
  let t = x;
  for (let i = 0; i < 5; i += 1) {
    const error = t * (0.66 + t * (-0.24 + t * 0.58)) - x;
    t -= error / (0.66 - 0.48 * t + 1.74 * t * t);
  }
  return 1 - (1 - t) ** 3;
}

/**
 * Determine whether the animated `<sunrise-sunset-open>` backdrop behind cards
 * requires dark ink on bright overcast/snow/fog skies (`'light'`) or bright ink
 * on deep cobalt, starry night, or storm skies (`'dark'`).
 */
export function resolveBackdropTone(skyCondition = 'clear', skyState = null) {
  const night = skyState?.night ?? 0;
  const twilight = Math.max(skyState?.dawn ?? 0, skyState?.dusk ?? 0);

  // Ice, heavy snow, and dense fog always paint bright pale cloud/snow veils.
  if (skyCondition === 'snow' || skyCondition === 'blizzard' || skyCondition === 'fog') {
    return 'light';
  }

  // Deep cobalt (`day.webp` top), starry `night.webp`, and storm/rain films carry dark tones.
  if (
    skyCondition === 'storm' ||
    skyCondition === 'rain' ||
    skyCondition === 'freezing-rain' ||
    skyCondition === 'hail' ||
    skyCondition === 'smoke' ||
    skyCondition === 'flurries' ||
    skyCondition === 'wind' ||
    (skyCondition === 'clear' && !(twilight > 0.28 && night <= 0.35))
  ) {
    return 'dark';
  }

  // Bright daytime cloud/mist/overcast/haze/dust/drizzle/showers switch to dark ink;
  // when nightfall deepens `grade`, transition to bright ink for nighttime legibility.
  return night > 0.42 ? 'dark' : 'light';
}

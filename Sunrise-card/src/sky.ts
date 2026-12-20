export type Time = Date | string;

export interface SkyTimes {
  sunrise: Time;
  sunset: Time;
  moonrise: Time;
  moonset: Time;
  /** Omit to follow the clock. Strings are local wall times, e.g. "13:45". */
  now?: Time;
  /** IANA location for Date inputs and the live clock. Defaults to the device zone. */
  timeZone?: string;
}

export const sampleTimes = {
  sunrise: "06:34", sunset: "18:00", moonrise: "11:06", moonset: "23:08"
};

export const horizon = 226;

export function arc(left: number, right: number, height: number) {
  const half = (right - left) / 2;
  const mid = left + half;
  const top = horizon - height;
  const shoulder = half * 0.43;
  return `M${left} ${horizon} C${left + shoulder} ${horizon - height * 0.15}
    ${mid - shoulder} ${top} ${mid} ${top} S${right - shoulder} ${horizon - height * 0.15}
    ${right} ${horizon}`;
}

export const sunArc = arc(58, 770, 167);
export const moonArc = arc(566, 944, 110);

const clamp = (p: number) => Math.min(1, Math.max(0, p));

export function minutes(value: Time, zone?: string): number {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) throw new RangeError("Invalid date");
    if (!zone) return value.getHours() * 60 + value.getMinutes();
    value = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(value);
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new RangeError("Expected a 24-hour time (HH:mm)");
  }
  return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}

export function clockTime(value: number) {
  return [Math.floor(value / 60), value % 60].map(n => String(n).padStart(2, "0")).join(":");
}

function interval(start: number, end: number, time: number) {
  if (end < start) {
    if (time <= end) time += 1440;
    end += 1440;
  }
  const progress = end === start ? 0 : clamp((time - start) / (end - start));
  return { progress, up: time >= start && time < end };
}

function phase(rise: Time, set: Time, now: Time, zone?: string) {
  // Preserve absolute dates (including DST changes) when the entire interval is dated.
  if (rise instanceof Date && set instanceof Date && now instanceof Date && set > rise) {
    return interval(+rise, +set, +now);
  }
  return interval(minutes(rise, zone), minutes(set, zone), minutes(now, zone));
}

export function skyState({ sunrise, sunset, moonrise, moonset, now = new Date(), timeZone }: SkyTimes) {
  const sun = phase(sunrise, sunset, now, timeZone);
  const moon = phase(moonrise, moonset, now, timeZone);
  const [rise, set, lunarRise, lunarSet, time] =
    [sunrise, sunset, moonrise, moonset, now].map(value => minutes(value, timeZone));

  // Blend through twilight for 90 minutes on either side of each solar event.
  const distance = (event: number) => Math.min(Math.abs(time - event), 1440 - Math.abs(time - event));
  const dawn = clamp(1 - distance(rise) / 90);
  const dusk = clamp(1 - distance(set) / 90);
  const night = sun.up ? 0 : 1 - Math.max(dawn, dusk);
  return {
    sun, moon, dawn, dusk, night,
    labels: [rise, set, lunarRise, lunarSet].map(clockTime)
  };
}

// Invert the x coordinate to evaluate cubic-bezier(0.22, 1, 0.36, 1).
export function travel(progress: number) {
  const x = clamp(progress);
  let t = x;
  for (let i = 0; i < 5; i++) {
    const error = t * (0.66 + t * (-0.24 + t * 0.58)) - x;
    t -= error / (0.66 - 0.48 * t + 1.74 * t * t);
  }
  return 1 - (1 - t) ** 3;
}

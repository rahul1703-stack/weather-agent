export const phaseNames = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous",
    "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
// Orthographic projection of the lit hemisphere. The terminator is a half ellipse.
export function moonFace(phase) {
    if (!Number.isFinite(phase))
        throw new RangeError("Invalid lunar phase");
    const cycle = ((phase % 1) + 1) % 1;
    const cosine = Math.cos(2 * Math.PI * cycle);
    const waxing = cycle < .5;
    const radius = Math.abs(22 * cosine).toFixed(3);
    const innerSweep = cosine >= 0 ? !waxing : waxing;
    return {
        name: phaseNames[Math.round(cycle * 8) % 8],
        light: (1 - cosine) / 2,
        path: `M0 -22A22 22 0 0 ${+waxing} 0 22A${radius} 22 0 0 ${+innerSweep} 0 -22Z`
    };
}
export const sampleTimes = {
    sunrise: "06:34", sunset: "18:00", moonrise: "11:06", moonset: "23:08"
};
const clamp = (p) => Math.min(1, Math.max(0, p));
export function minutes(value, zone) {
    if (value instanceof Date) {
        if (!Number.isFinite(value.getTime()))
            throw new RangeError("Invalid date");
        if (!zone)
            return value.getHours() * 60 + value.getMinutes();
        value = new Intl.DateTimeFormat("en-GB", {
            timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
        }).format(value);
        if (value.startsWith("24:"))
            value = "00:" + value.slice(3);
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
        throw new RangeError("Expected a 24-hour time (HH:mm)");
    }
    return Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
}
export function clockTime(value) {
    return [Math.floor(value / 60), value % 60].map(n => String(n).padStart(2, "0")).join(":");
}
function interval(start, end, time) {
    if (end < start) {
        if (time <= end)
            time += 1440;
        end += 1440;
    }
    const progress = end === start ? 0 : clamp((time - start) / (end - start));
    return { progress, up: time >= start && time < end };
}
function phase(rise, set, now, zone) {
    // Preserve absolute dates (including DST changes) when the entire interval is dated.
    if (rise instanceof Date && set instanceof Date && now instanceof Date && set > rise) {
        return interval(+rise, +set, +now);
    }
    return interval(minutes(rise, zone), minutes(set, zone), minutes(now, zone));
}
export function skyState({ sunrise, sunset, moonrise, moonset, now = new Date(), timeZone }) {
    const sun = phase(sunrise, sunset, now, timeZone);
    const moon = phase(moonrise, moonset, now, timeZone);
    const [rise, set, lunarRise, lunarSet, time] = [sunrise, sunset, moonrise, moonset, now].map(value => minutes(value, timeZone));
    // Blend through twilight for 90 minutes on either side of each solar event.
    const distance = (event) => Math.min(Math.abs(time - event), 1440 - Math.abs(time - event));
    const dawn = clamp(1 - distance(rise) / 90);
    const dusk = clamp(1 - distance(set) / 90);
    const night = sun.up ? 0 : 1 - Math.max(dawn, dusk);
    return {
        sun, moon, dawn, dusk, night,
        labels: [rise, set, lunarRise, lunarSet].map(clockTime)
    };
}

import { logger } from '../utils/logger.js';

const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const J1970 = 2440588;
const J2000 = 2451545;
const OBLIQUITY = RAD * 23.4397;

const toDays = (date) => date.valueOf() / DAY_MS - 0.5 + J1970 - J2000;

function getMoonCoordinates(d) {
  const L = RAD * (218.316 + 13.176396 * d);
  const M = RAD * (134.963 + 13.064993 * d);
  const F = RAD * (93.272 + 13.229350 * d);
  const l = L + RAD * 6.289 * Math.sin(M);
  const b = RAD * 5.128 * Math.sin(F);
  const dist = 385001 - 20905 * Math.cos(M);
  const ra = Math.atan2(
    Math.sin(l) * Math.cos(OBLIQUITY) - Math.tan(b) * Math.sin(OBLIQUITY),
    Math.cos(l)
  );
  const dec = Math.asin(
    Math.sin(b) * Math.cos(OBLIQUITY) + Math.cos(b) * Math.sin(OBLIQUITY) * Math.sin(l)
  );
  return { ra, dec, dist };
}

function getMoonAltitudeRad(date, lat, lon) {
  const lw = RAD * -lon;
  const phi = RAD * lat;
  const d = toDays(date);
  const c = getMoonCoordinates(d);
  const sidereal = RAD * (280.16 + 360.9856235 * d) - lw;
  const H = sidereal - c.ra;
  let h = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
  // Atmospheric refraction correction
  h += RAD * 0.017 / Math.tan(h + RAD * 10.26 / (h + RAD * 5.10));
  return h;
}

function findNextMoonEvents(now, lat, lon) {
  const hc = 0.133 * RAD;
  const baseMs = now.getTime();
  // Scan from 18h ago through 24h ahead in 1h steps to capture active rise/set window & next transitions
  const h0 = (offsetH) => getMoonAltitudeRad(new Date(baseMs + offsetH * 3600000), lat, lon) - hc;

  const rises = [];
  const sets = [];
  let yPrev = h0(-18);

  for (let i = -18; i < 24; i += 2) {
    const y0 = yPrev;
    const y1 = h0(i + 1);
    const y2 = h0(i + 2);
    yPrev = y2;

    const a = (y0 + y2) / 2 - y1;
    const b = (y2 - y0) / 2;
    const d = b * b - 4 * a * y1;

    if (d >= 0 && Math.abs(a) > 1e-9) {
      const dx = Math.sqrt(d) / (2 * Math.abs(a));
      const xe = -b / (2 * a);
      for (const root of [xe - dx, xe + dx]) {
        if (Math.abs(root) <= 1) {
          const eventMs = baseMs + (i + 1 + root) * 3600000;
          const slope = 2 * a * root + b;
          if (slope > 0) rises.push(eventMs);
          else sets.push(eventMs);
        }
      }
    } else if (y0 * y2 < 0) {
      const frac = -y0 / (y2 - y0);
      const eventMs = baseMs + (i + frac * 2) * 3600000;
      if (y2 > y0) rises.push(eventMs);
      else sets.push(eventMs);
    }
  }

  rises.sort((a, b) => a - b);
  sets.sort((a, b) => a - b);

  const curAltRad = getMoonAltitudeRad(now, lat, lon);
  const isUp = curAltRad > hc;

  let activeRiseMs = null;
  let activeSetMs = null;
  if (isUp) {
    activeRiseMs = [...rises].reverse().find((t) => t <= baseMs) ?? rises[0] ?? null;
    activeSetMs = sets.find((t) => t > (activeRiseMs ?? baseMs) && t >= baseMs) ?? sets[0] ?? null;
  } else {
    activeRiseMs = rises.find((t) => t >= baseMs) ?? rises[rises.length - 1] ?? null;
    activeSetMs =
      sets.find((t) => t > (activeRiseMs ?? baseMs)) ??
      [...sets].reverse().find((t) => t <= baseMs) ??
      null;
  }

  return {
    isUp,
    altitudeDeg: Math.round((curAltRad / RAD) * 10) / 10,
    moonrise: activeRiseMs ? new Date(activeRiseMs).toISOString() : null,
    moonset: activeSetMs ? new Date(activeSetMs).toISOString() : null,
  };
}

/**
 * Calculate accurate Moon Phase, Illumination %, Phase Name, Moonrise/Moonset & Live Sky Status
 */
export function calculateMoonPhase(date = new Date(), lat = 28.6139, lon = 77.209) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();

  // Julian date calculation (fractional day for smooth live illumination)
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const dayFraction =
    (date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600) / 24;
  const jd =
    Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + dayFraction + b - 1524.5;

  // Days since known New Moon (Jan 6, 2000 18:14 UTC -> JD 2451549.5)
  const daysSinceNew = jd - 2451549.5;
  const newMoons = daysSinceNew / 29.53058867;
  const phase = newMoons - Math.floor(newMoons); // 0.0 to 1.0

  // Illumination percentage
  const illumination = Math.round(((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 100);

  // Phase Name & Code
  let phaseName = 'New Moon';

  if (phase < 0.03 || phase >= 0.97) {
    phaseName = 'New Moon';
  } else if (phase < 0.22) {
    phaseName = 'Waxing Crescent';
  } else if (phase < 0.28) {
    phaseName = 'First Quarter';
  } else if (phase < 0.47) {
    phaseName = 'Waxing Gibbous';
  } else if (phase < 0.53) {
    phaseName = 'Full Moon';
  } else if (phase < 0.72) {
    phaseName = 'Waning Gibbous';
  } else if (phase < 0.78) {
    phaseName = 'Last Quarter';
  } else {
    phaseName = 'Waning Crescent';
  }

  // Days until next Full Moon
  let daysToFull = (0.5 - phase) * 29.53058867;
  if (daysToFull < 0) daysToFull += 29.53058867;
  const nextFullMoonDate = new Date(date.getTime() + daysToFull * 86400000).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

  const times = findNextMoonEvents(date, lat, lon);

  return {
    phase: parseFloat(phase.toFixed(3)),
    ageDays: parseFloat((phase * 29.53058867).toFixed(1)),
    illumination,
    phaseName,
    nextFullMoon: nextFullMoonDate,
    daysToFullMoon: Math.round(daysToFull),
    latitude: lat,
    ...times,
  };
}

const MARINE_FIELDS = 'wave_height,wave_direction,wave_period,sea_surface_temperature,swell_wave_height';

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function degToCompass(deg) {
  if (deg == null || Number.isNaN(deg)) return null;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
}

function describeSeaState(waveHeightMeters) {
  if (waveHeightMeters == null) return 'No coastal sea data';
  if (waveHeightMeters < 0.1) return 'Calm glassy sea';
  if (waveHeightMeters < 0.5) return 'Smooth sea';
  if (waveHeightMeters < 1.25) return 'Slight swell';
  if (waveHeightMeters < 2.5) return 'Moderate swell';
  if (waveHeightMeters < 4.0) return 'Rough sea';
  return 'High swell';
}

function calculateLunarTideCycle(moonInfo, lon, now = new Date()) {
  const M2_HOURS = 12.4206;
  const HALF_M2 = M2_HOURS / 2;
  const utcHours = now.getUTCHours() + now.getUTCMinutes() / 60;
  const localSolarHours = utcHours + (lon || 0) / 15;
  const lunarLagHours = moonInfo.phase * 24;
  // Semi-diurnal tidal progress from latest lunar high-water window (0..12.42h)
  const hoursIntoCycle = (((localSolarHours - lunarLagHours) % M2_HOURS) + M2_HOURS) % M2_HOURS;

  let tidePhase = 'Rising tide';
  if (hoursIntoCycle < 1.0 || hoursIntoCycle > M2_HOURS - 1.0) {
    tidePhase = 'High tide slack';
  } else if (hoursIntoCycle < HALF_M2 - 0.8) {
    tidePhase = 'Falling tide';
  } else if (hoursIntoCycle <= HALF_M2 + 0.8) {
    tidePhase = 'Low tide slack';
  }

  const hoursToHigh = hoursIntoCycle === 0 ? 0 : M2_HOURS - hoursIntoCycle;
  const hoursToLow = hoursIntoCycle <= HALF_M2 ? HALF_M2 - hoursIntoCycle : M2_HOURS + HALF_M2 - hoursIntoCycle;

  const nextHighTideIso = new Date(now.getTime() + hoursToHigh * 3600000).toISOString();
  const nextLowTideIso = new Date(now.getTime() + hoursToLow * 3600000).toISOString();

  let springNeap = 'Moderate tide';
  if (moonInfo.illumination >= 82 || moonInfo.illumination <= 18) {
    springNeap = 'Spring tide';
  } else if (moonInfo.illumination >= 35 && moonInfo.illumination <= 65) {
    springNeap = 'Neap tide';
  }

  return {
    tidePhase,
    springNeap,
    hoursToHigh: Number(hoursToHigh.toFixed(1)),
    hoursToLow: Number(hoursToLow.toFixed(1)),
    nextHighTideIso,
    nextLowTideIso,
  };
}

function buildMarineUrl(lats, lons) {
  const url = new URL('https://marine-api.open-meteo.com/v1/marine');
  url.searchParams.append('latitude', lats);
  url.searchParams.append('longitude', lons);
  url.searchParams.append('cell_selection', 'sea');
  url.searchParams.append('current', MARINE_FIELDS);
  url.searchParams.append('hourly', 'wave_height,wave_period');
  url.searchParams.append('forecast_days', '2');
  return url.toString();
}

function extractHourlyWaves(hourly) {
  const times = hourly?.time || [];
  const heights = hourly?.wave_height || [];
  const periods = hourly?.wave_period || [];
  if (!times.length) return [];

  const nowMs = Date.now();
  const points = [];
  for (let i = 0; i < times.length && points.length < 16; i += 1) {
    const tMs = Date.parse(`${times[i]}:00Z`);
    if (!Number.isNaN(tMs) && tMs < nowMs - 3600000) continue;
    if (heights[i] == null) continue;
    points.push({
      time: times[i],
      waveHeightM: Number(heights[i].toFixed(2)),
      wavePeriodS: periods[i] != null ? Math.round(periods[i]) : null,
    });
  }
  return points;
}

async function findNearestSeaPoint(lat, lon) {
  const offsets = [
    [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8],
    [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6],
    [1.5, 1.5], [1.5, -1.5], [-1.5, 1.5], [-1.5, -1.5],
    [3.0, 0], [-3.0, 0], [0, 3.0], [0, -3.0],
  ];
  const validPts = offsets
    .map(([dLat, dLon]) => [lat + dLat, lon + dLon])
    .filter(([pLat, pLon]) => pLat >= -85 && pLat <= 85 && pLon >= -180 && pLon <= 180);

  const url = buildMarineUrl(
    validPts.map((p) => p[0].toFixed(3)).join(','),
    validPts.map((p) => p[1].toFixed(3)).join(',')
  );

  const resp = await fetch(url, {
    headers: { 'User-Agent': 'SkyGuard/1.0' },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return null;

  const list = await resp.json();
  const items = Array.isArray(list) ? list : [list];
  let best = null;
  let bestDist = Infinity;

  for (const item of items) {
    if (item?.current?.wave_height == null) continue;
    const distKm = haversineKm(lat, lon, item.latitude, item.longitude);
    if (distKm < bestDist) {
      bestDist = distKm;
      best = { item, distKm };
    }
  }
  return best;
}

/**
 * Fetch Marine, Sea Surface Temp, Swell & Lunar Tide telemetry from Open-Meteo Marine API
 */
export async function fetchMarineTelemetry(lat, lon) {
  const moonInfo = calculateMoonPhase(new Date(), lat, lon);
  const lunarTide = calculateLunarTideCycle(moonInfo, lon);

  try {
    const response = await fetch(buildMarineUrl(String(lat), String(lon)), {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(8000),
    });

    let marinePoint = response.ok ? await response.json() : null;
    let isCoastal = marinePoint?.current?.wave_height != null;
    let nearestCoastKm = 0;

    if (!isCoastal) {
      const nearest = await findNearestSeaPoint(lat, lon);
      if (nearest) {
        marinePoint = nearest.item;
        nearestCoastKm = nearest.distKm;
      }
    }

    const cur = marinePoint?.current;
    const waveHeightM = cur?.wave_height;

    if (waveHeightM == null) {
      return {
        isCoastal: false,
        moon: moonInfo,
        tide: {
          status: 'Inland',
          waveHeight: '--',
          wavePeriod: '--',
          tideState: lunarTide.tidePhase,
          ...lunarTide,
          hourlyWaves: [],
        },
      };
    }

    const wavePeriodS = cur?.wave_period;
    const waveDirectionDeg = cur?.wave_direction != null ? Math.round(cur.wave_direction) : null;
    const seaSurfaceTempC = cur?.sea_surface_temperature;
    const swellHeightM = cur?.swell_wave_height;

    return {
      isCoastal,
      nearestCoastKm,
      marineCoords: {
        latitude: marinePoint.latitude,
        longitude: marinePoint.longitude,
      },
      moon: moonInfo,
      tide: {
        status: isCoastal ? 'Coastal telemetry' : `Nearest coast · ${nearestCoastKm} km`,
        waveHeight: `${waveHeightM.toFixed(1)} m`,
        waveHeightM: Number(waveHeightM.toFixed(2)),
        wavePeriod: wavePeriodS != null ? `${Math.round(wavePeriodS)} s` : '--',
        wavePeriodS: wavePeriodS != null ? Math.round(wavePeriodS) : null,
        waveDirection: waveDirectionDeg,
        compassDirection: degToCompass(waveDirectionDeg),
        seaSurfaceTempC: seaSurfaceTempC != null ? Number(seaSurfaceTempC.toFixed(1)) : null,
        swellHeightM: swellHeightM != null ? Number(swellHeightM.toFixed(2)) : null,
        tideState: describeSeaState(waveHeightM),
        ...lunarTide,
        hourlyWaves: extractHourlyWaves(marinePoint.hourly),
      },
    };
  } catch (err) {
    logger.warn('Marine telemetry fetch error:', err.message);
    return {
      degraded: true,
      isCoastal: false,
      moon: moonInfo,
      tide: {
        status: 'Offline',
        waveHeight: '--',
        wavePeriod: '--',
        tideState: lunarTide.tidePhase,
        ...lunarTide,
        hourlyWaves: [],
      },
    };
  }
}

/**
 * SkyGuard Deterministic Risk Engine
 * Scores each hazard category 0–100 using meteorologically sound formulas.
 *
 * Four-tier severity mapping:
 *   0–25  → Green  (Low estimated risk)
 *   26–50 → Yellow (Be Aware / Moderate elevation)
 *   51–75 → Orange (Take Precautions / Severe threshold crossed)
 *   76–100→ Red    (Immediate Action / Extreme emergency)
 */

const UNKNOWN = { name: 'Unknown', label: 'Risk unavailable', color: '#94a3b8' };

// ─── TIER DEFINITIONS ──────────────────────────────────────

const TIERS = [
  { name: 'Green', min: 0, max: 25, color: 'hsl(145, 65%, 42%)', label: 'Low estimated risk' },
  { name: 'Yellow', min: 26, max: 50, color: 'hsl(45, 90%, 55%)', label: 'Be Aware' },
  { name: 'Orange', min: 51, max: 75, color: 'hsl(25, 95%, 55%)', label: 'Take Precautions' },
  { name: 'Red', min: 76, max: 100, color: 'hsl(0, 80%, 55%)', label: 'Immediate Action' },
];

/**
 * Get tier info from a 0–100 score
 */
function getTier(score) {
  if (!Number.isFinite(score)) return UNKNOWN;
  const s = Math.max(0, Math.min(100, Math.round(score)));
  return TIERS.find((t) => s >= t.min && s <= t.max) || TIERS[0];
}

// ─── HEATWAVE SCORE ────────────────────────────────────────
// Uses Steadman Heat Index & IMD/NOAA thresholds
function scoreHeatwave(weather, isIndia = false) {
  const { temperature_2m: temp, relative_humidity_2m: rh, apparent_temperature: apparentTemp } = weather?.current ?? {};
  if (![temp, rh, apparentTemp].every(Number.isFinite)) return null;

  const hi = computeHeatIndex(temp, rh);
  const maxTemp = Math.max(temp, hi, apparentTemp);

  // Realistic Heatwave thresholds:
  // Under 35°C: 0 risk
  // 35–37.9°C: 10–25 (Mild warmth)
  // 38–41.9°C: 30–50 (Yellow - Heat Caution)
  // 42–45.9°C: 55–75 (Orange - IMD Heatwave)
  // 46°C+: 80–100 (Red - Severe Heatwave)
  if (maxTemp >= 48) return 100;
  if (maxTemp >= 46) return 85;
  if (maxTemp >= 44) return 75;
  if (maxTemp >= 42) return 60;
  if (maxTemp >= 40) return 45;
  if (maxTemp >= 38) return 30;
  if (maxTemp >= 35) return 15;
  return 0;
}

function computeHeatIndex(T, RH) {
  if (T < 27) return T;
  const TF = T * 9 / 5 + 32;
  let HI = -42.379 + 2.04901523 * TF + 10.14333127 * RH
    - 0.22475541 * TF * RH - 0.00683783 * TF * TF
    - 0.05481717 * RH * RH + 0.00122874 * TF * TF * RH
    + 0.00085282 * TF * RH * RH - 0.00000199 * TF * TF * RH * RH;
  return (HI - 32) * 5 / 9;
}

// ─── WILDFIRE SCORE ────────────────────────────────────────
// Requires dry conditions (RH < 30%), warm temp (> 28°C), and wind (> 15 km/h)
function scoreWildfire(weather, nearbyEvents = []) {
  const { temperature_2m: temp, relative_humidity_2m: rh, wind_speed_10m: wind } = weather?.current ?? {};
  if (![temp, rh, wind].every(Number.isFinite)) return null;

  let score = 0;

  // Fire weather requires low humidity AND high temperature
  if (rh < 15 && temp > 35) score += 40;
  else if (rh < 25 && temp > 30) score += 25;
  else if (rh < 35 && temp > 28) score += 12;

  // Wind speed multiplier
  if (wind > 45 && rh < 30) score += 35;
  else if (wind > 30 && rh < 35) score += 20;
  else if (wind > 20 && rh < 40) score += 10;

  // Active fire events within 300km
  const fireEvents = nearbyEvents.filter(
    (e) => e.category?.toLowerCase().includes('fire') && (e.distanceKm ?? 999) <= 300
  );
  if (fireEvents.length > 0) {
    const closestDist = Math.min(...fireEvents.map((e) => e.distanceKm ?? 300));
    const proximityScore = Math.round(50 * Math.max(0, 1 - closestDist / 300));
    score = Math.max(score, proximityScore);
  }

  return Math.min(100, score);
}

// ─── FLOOD SCORE ───────────────────────────────────────────
// Next 24h precipitation sum from current hour + daily max
function scoreFlood(weather, isIndia = false) {
  const { precipitation, time } = weather?.hourly ?? {};
  const stamp = weather?.current?.time;
  const hour = typeof stamp === 'string' && stamp.slice(0, 13);
  if (!hour || !Array.isArray(time) || !Array.isArray(precipitation)) return null;
  // AccuWeather starts with the next hour. Require a contiguous 24-hour window.
  const offset = weather.source === 'accuweather' ? 1 : 0;
  const anchor = Date.parse(hour + ':00Z');
  if (!Number.isFinite(anchor)) return null;
  const expected = i => new Date(anchor + (i + offset) * 3600000).toISOString().slice(0, 13);
  const first = expected(0);
  const start = time.findIndex(t => typeof t === 'string' && t.slice(0, 13) === first);
  if (start < 0 || time.length < start + 24) return null;
  for (let i = 0; i < 24; i++) {
    if (time[start + i]?.slice(0, 13) !== expected(i)) return null;
  }
  const window = precipitation.slice(start, start + 24);
  if (window.length !== 24 || !window.every(Number.isFinite)) return null;

  const next24hPrecip = window.reduce((sum, p) => sum + p, 0);
  const daily = weather.daily?.precipitation_sum?.[0];
  const totalRain = Number.isFinite(daily) ? Math.max(next24hPrecip, daily) : next24hPrecip;

  return scoreRainfall(totalRain);
}

function scoreRainfall(totalRain) {
  if (totalRain >= 180) return 100;
  if (totalRain >= 140) return 85;
  if (totalRain >= 100) return 75;
  if (totalRain >= 65) return 55;
  if (totalRain >= 35) return 35;
  if (totalRain >= 15) return 15;
  return 0;
}

// ─── STORM SCORE ───────────────────────────────────────────
// Wind gusts + thunderstorm weather codes (95-99) + pressure drop
function scoreStorm(weather, nearbyEvents = []) {
  const { wind_gusts_10m: gusts, pressure_msl: mslPressure, weather_code: weatherCode } = weather?.current ?? {};
  if (![gusts, mslPressure, weatherCode].every(Number.isFinite)) return null;

  let score = 0;

  // Severe Weather Codes:
  // 95: Thunderstorm slight/moderate (+35)
  // 96, 99: Thunderstorm with hail (+55)
  if (weatherCode === 96 || weatherCode === 99) score += 55;
  else if (weatherCode === 95) score += 35;
  else if (weatherCode >= 80 && weatherCode <= 82) score += 20; // Heavy shower

  // Wind gusts (km/h)
  if (gusts > 90) score += 45;
  else if (gusts > 70) score += 30;
  else if (gusts > 50) score += 15;

  // Low Mean Sea Level Pressure (MSLP < 1000 hPa)
  if (mslPressure < 990 && gusts > 40) score += 25;
  else if (mslPressure < 1000 && gusts > 30) score += 10;

  // Nearby storm events with distance decay (< 300km)
  const stormEvents = nearbyEvents.filter(
    (e) => (e.category?.toLowerCase().includes('storm') || e.categoryCode === 'TC') &&
           (e.distanceKm ?? 999) <= 300
  );

  if (stormEvents.length > 0) {
    const closestDist = Math.min(...stormEvents.map((e) => e.distanceKm ?? 300));
    const proximityBonus = Math.round(30 * Math.max(0, 1 - closestDist / 300));
    score += proximityBonus;
  }

  return Math.min(100, score);
}

// ─── CYCLONE SCORE ─────────────────────────────────────────
// Wind speed + Mean Sea Level Pressure + Cyclone Proximity with distance decay
function scoreCyclone(weather, nearbyEvents = [], isIndia = false) {
  let score = 0;

  const { wind_speed_10m: wind, wind_gusts_10m: gusts, pressure_msl: mslPressure } = weather?.current ?? {};
  if (![wind, gusts, mslPressure].every(Number.isFinite)) return null;

  // IMD / International Cyclone Scale based on wind speed (km/h)
  if (wind >= 220 || gusts >= 250) score = 100;     // Extremely Severe / Super Cyclone
  else if (wind >= 165 || gusts >= 190) score = 85;  // Very Severe Cyclonic Storm
  else if (wind >= 118 || gusts >= 140) score = 70;  // Severe Cyclonic Storm
  else if (wind >= 89 || gusts >= 105) score = 50;   // Cyclonic Storm
  else if (wind >= 62 || gusts >= 75) score = 30;    // Deep Depression
  else if (wind >= 45) score = 15;                   // Depression

  // MSL Pressure drop below 995 hPa combined with high winds
  if (mslPressure < 970 && wind > 60) score = Math.max(score, 85);
  else if (mslPressure < 985 && wind > 50) score = Math.max(score, 65);
  else if (mslPressure < 995 && wind > 40) score = Math.max(score, 40);

  // Proximity to active cyclone tracks (GDACS / EONET) with strict distance decay
  const cycloneEvents = nearbyEvents.filter(
    (e) => (e.category?.toLowerCase().includes('cyclone') || e.categoryCode === 'TC') &&
           (e.distanceKm ?? 999) <= 600 // Only within 600km affects local score
  );

  if (cycloneEvents.length > 0) {
    for (const event of cycloneEvents) {
      const dist = event.distanceKm ?? 600;
      const baseSev = event.baseSeverity || 60;
      // Linear decay from 100% at 0km to 0% at 600km
      const decay = Math.max(0, 1 - dist / 600);
      const eventImpact = Math.round(baseSev * decay);
      score = Math.max(score, eventImpact);
    }
  }

  return Math.min(100, score);
}

// ─── SEISMIC SCORE ─────────────────────────────────────────
// Real-time USGS earthquake magnitude & distance decay
function scoreSeismic(nearbyQuakes = [], lat = 0, lon = 0, isIndia = false) {
  if (!nearbyQuakes || nearbyQuakes.length === 0) return 0;

  let maxScore = 0;

  for (const quake of nearbyQuakes) {
    const mag = quake.magnitude || 0;
    const dist = quake.distanceKm ?? 1;

    // Only quakes within 400km impact local ground motion
    if (dist > 400 || mag < 3.0) continue;

    // M3.0 @ 0km = ~10 pts, M5.0 @ 0km = ~45 pts, M7.0 @ 0km = ~90 pts
    const distanceDecay = Math.max(0, 1 - dist / 400);
    const magFactor = Math.pow(mag / 7, 2); // Normalized to M7
    let score = Math.round(magFactor * distanceDecay * 100);

    if (quake.tsunami) score = Math.min(100, score + 20);

    maxScore = Math.max(maxScore, score);
  }

  return Math.min(100, maxScore);
}

// ─── MAIN RISK COMPUTATION ─────────────────────────────────

/**
 * Compute all risk scores for a location
 */
export function computeRiskScores(weather, hazardData, lat, lon, countryCode = '') {
  const isIndia = countryCode.toUpperCase() === 'IN';

  const allNearbyEvents = [
    ...(hazardData.eonet || []),
    ...(hazardData.gdacs || []),
  ];

  const scores = {
    heatwave: scoreHeatwave(weather, isIndia),
    wildfire: scoreWildfire(weather, allNearbyEvents),
    flood: scoreFlood(weather, isIndia),
    storm: scoreStorm(weather, allNearbyEvents),
    cyclone: scoreCyclone(weather, allNearbyEvents, isIndia),
    seismic: Array.isArray(hazardData.usgs) ? scoreSeismic(hazardData.usgs, lat, lon, isIndia) : null,
  };

  // Preserve official warnings independently of experimental scores.
  const officialWarnings = (hazardData.sachet || []).filter(
    (w) => (w.distanceKm == null || w.distanceKm <= 200)
  );

  // Event-feed coverage and official notices do not change a calculated score.
  // An empty earthquake feed alone cannot establish local weather risk.
  const { seismic, ...weatherScores } = scores;
  const available = Object.values(weatherScores).filter(Number.isFinite);
  const incomplete = available.length < Object.keys(weatherScores).length ||
    !Number.isFinite(seismic) || Boolean(hazardData.degraded);
  if (Number.isFinite(seismic) && (available.length || seismic > 0)) available.push(seismic);
  const overallScore = available.length ? Math.max(...available) : null;
  const overallTier = getTier(overallScore);

  // Per-category tiers
  const categoryTiers = {};
  for (const [key, score] of Object.entries(scores)) {
    categoryTiers[key] = { score, ...getTier(score) };
  }

  return {
    scores,
    categoryTiers,
    overallScore,
    overallTier,
    officialWarnings: officialWarnings.map((w) => ({
      title: w.title,
      distanceKm: w.distanceKm,
      expires: w.expires,
      severity: w.originalSeverity || w.alertLevel,
      source: w.source,
      description: w.description,
      instruction: w.instruction,
    })),
    meta: {
      isIndia,
      incomplete,
      computedAt: new Date().toISOString(),
    },
  };
}

// Synthetic inputs stay separate from provider feeds, observations and live alerts.
export function simulateWeather({ temperature, humidity, wind, rainfall }) {
  const current = {
    temperature_2m: temperature,
    apparent_temperature: computeHeatIndex(temperature, humidity),
    relative_humidity_2m: humidity,
    wind_speed_10m: wind,
  };
  return {
    heatwave: scoreHeatwave({ current }),
    wildfire: scoreWildfire({ current }),
    flood: scoreRainfall(rainfall),
  };
}

export { getTier, TIERS };

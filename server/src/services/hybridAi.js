/**
 * Hybrid AI Engine — Phase 5 Integration
 * Combines FastAPI ML 6-hour rainfall probability & historical empirical percentiles
 * with Phase 2 rule-based regional exposure assessments, providing an independent
 * deterministic fallback whenever the ML microservice is offline or out-of-envelope.
 */

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from '../config.js';
import { cache } from '../middleware/cache.js';
import { logger } from '../utils/logger.js';
import { waitForLocalMlReady } from './mlLauncher.js';

const LOCAL_EVAL_PATH = fileURLToPath(new URL('../../../ml/artifacts/india-v2/evaluation.json', import.meta.url));
const INDIA_ENVELOPE = { minLat: 6, maxLat: 38, minLon: 68, maxLon: 98 };
const LEVELS = ['low', 'moderate', 'high', 'severe'];

export function isInsideIndiaEnvelope(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= INDIA_ENVELOPE.minLat &&
    lat <= INDIA_ENVELOPE.maxLat &&
    lon >= INDIA_ENVELOPE.minLon &&
    lon <= INDIA_ENVELOPE.maxLon
  );
}

/**
 * Extract 24 consecutive UTC hourly rows (t-23..t) in metric units compatible
 * with `ml/predict.py`. Returns null if required fields or continuity are incomplete.
 */
export function extractMlHistoryWindow(weather) {
  const hourly = weather?.hourly;
  const stamp = weather?.current?.time?.slice(0, 16);
  if (!Array.isArray(hourly?.time) || !stamp || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(stamp)) {
    return null;
  }

  const offsetSec = Number.isFinite(weather?.utc_offset_seconds) ? weather.utc_offset_seconds : 0;
  const anchorLocalMs = Date.parse(`${stamp.slice(0, 13)}:00Z`);
  if (!Number.isFinite(anchorLocalMs)) return null;

  const indexMap = new Map(hourly.time.map((t, i) => [t?.slice(0, 16), i]));
  const units = weather.hourly_units ?? {};

  const toCelsius = (val, unit) => (unit === '°F' ? ((val - 32) * 5) / 9 : val);
  const toKmh = (val, unit) => (unit === 'mph' ? val * 1.609344 : unit === 'm/s' ? val * 3.6 : val);
  const toMm = (val, unit) => (unit === 'inch' ? val * 25.4 : val);

  const time = [];
  const temperature_2m = [];
  const relative_humidity_2m = [];
  const pressure_msl = [];
  const wind_speed_10m = [];
  const rain = [];

  for (let i = 0; i < 24; i++) {
    const localMs = anchorLocalMs + (i - 23) * 3600000;
    const localKey = new Date(localMs).toISOString().slice(0, 16);
    const idx = indexMap.get(localKey);
    if (idx == null) return null;

    const tVal = hourly.temperature_2m?.[idx];
    const hVal = hourly.relative_humidity_2m?.[idx];
    const pVal = hourly.pressure_msl?.[idx];
    const wVal = hourly.wind_speed_10m?.[idx];
    const rBase = hourly.rain?.[idx];
    const rShowers = hourly.showers?.[idx];

    if (![tVal, hVal, pVal, wVal, rBase].every(Number.isFinite)) {
      return null;
    }

    const totalRain = toMm(rBase, units.rain) + (Number.isFinite(rShowers) ? toMm(rShowers, units.showers || units.rain) : 0);

    time.push(new Date(localMs - offsetSec * 1000).toISOString().slice(0, 19) + 'Z');
    temperature_2m.push(Number(toCelsius(tVal, units.temperature_2m).toFixed(3)));
    relative_humidity_2m.push(Number(hVal.toFixed(2)));
    pressure_msl.push(Number(pVal.toFixed(2)));
    wind_speed_10m.push(Number(toKmh(wVal, units.wind_speed_10m).toFixed(3)));
    rain.push(Number(totalRain.toFixed(4)));
  }

  return { time, temperature_2m, relative_humidity_2m, pressure_msl, wind_speed_10m, rain };
}

/**
 * Deterministic independent fallback using next-6h Open-Meteo probabilities/accumulations,
 * prior-6h persistence, and Phase 2 regional exposure assessment.
 */
export function buildRuleFallback(weather, regional, lat, lon, reason) {
  const hourly = weather?.hourly;
  const stamp = weather?.current?.time?.slice(0, 16);
  const startIdx = Array.isArray(hourly?.time) && stamp
    ? hourly.time.findIndex((t) => t?.slice(0, 13) === stamp.slice(0, 13))
    : -1;

  let next6hRainMm = 0;
  let maxNext6hProb = null;
  let validNextHours = 0;

  if (startIdx >= 0) {
    const units = weather.hourly_units ?? {};
    const factor = units.rain === 'inch' || units.precipitation === 'inch' ? 25.4 : 1;
    for (let k = 1; k <= 6; k++) {
      const idx = startIdx + k;
      if (idx >= hourly.time.length) break;
      const r = hourly.rain?.[idx];
      const sh = hourly.showers?.[idx];
      const precip = hourly.precipitation?.[idx];
      const amt = Number.isFinite(r)
        ? (r + (Number.isFinite(sh) ? sh : 0)) * factor
        : (Number.isFinite(precip) ? precip * factor : null);
      if (Number.isFinite(amt)) {
        next6hRainMm += amt;
        validNextHours += 1;
      }
      const pp = hourly.precipitation_probability?.[idx];
      if (Number.isFinite(pp)) {
        maxNext6hProb = maxNext6hProb == null ? pp / 100 : Math.max(maxNext6hProb, pp / 100);
      }
    }
  }

  // Persistence signal from prior 6h timeline or hourly slice
  let prior6hRainMm = 0;
  if (startIdx >= 5) {
    for (let k = 0; k < 6; k++) {
      const idx = startIdx - k;
      const r = hourly?.rain?.[idx] ?? 0;
      const sh = hourly?.showers?.[idx] ?? 0;
      if (Number.isFinite(r)) prior6hRainMm += r + (Number.isFinite(sh) ? sh : 0);
    }
  }

  const ruleRainSignal = (regional?.timeline || []).slice(0, 6).some((h) =>
    ['moderate', 'high', 'severe'].includes(h.assessments?.rain?.severity) ||
    ['moderate', 'high', 'severe'].includes(h.assessments?.drainage?.severity)
  );

  // Derive calibrated fallback probability from NWP precip chance & accumulation
  const fallbackProb = maxNext6hProb != null
    ? Number(maxNext6hProb.toFixed(4))
    : validNextHours > 0
      ? Number(Math.min(0.95, next6hRainMm >= 1.0 ? 0.65 + Math.min(0.25, next6hRainMm * 0.02) : next6hRainMm * 0.35).toFixed(4))
      : null;

  const insights = [];
  if (fallbackProb != null) {
    insights.push({
      kind: 'fallback-rainfall',
      title: '6h rainfall estimate (rule & NWP fallback)',
      detail: `Next 6h estimated chance ${Math.round(fallbackProb * 100)}% (${next6hRainMm.toFixed(1)} mm forecast); ML service offline (${reason}).`,
      severity: fallbackProb >= 0.6 || ruleRainSignal ? 'moderate' : 'low',
    });
  } else {
    insights.push({
      kind: 'fallback-unavailable',
      title: 'ML rainfall forecast unavailable',
      detail: `Using regional rule assessment only (${reason}).`,
      severity: 'low',
    });
  }

  if (regional?.profile) {
    insights.push({
      kind: 'regional-exposure',
      title: `${regional.profile.name} (${regional.profile.type}) exposure`,
      detail: regional.profile.exposure,
      severity: regional.severity || 'low',
    });
  }

  return {
    status: 'fallback',
    available: false,
    mode: 'rule-based-fallback',
    reason,
    location: { latitude: lat, longitude: lon },
    sixHourRainfall: {
      probability: fallbackProb,
      randomForestProbability: null,
      logisticRegressionProbability: null,
      persistenceEvent: prior6hRainMm >= 1.0,
      signal: (fallbackProb ?? 0) >= 0.5 || ruleRainSignal,
      source: 'Open-Meteo NWP + Regional Rules',
    },
    anomalies: null,
    regionalExposure: regional?.profile ?? null,
    combinedSeverity: regional?.severity ?? 'unknown',
    agreement: 'fallback-only',
    insights,
  };
}

/**
 * Fuse Python ML predictions + historical percentiles + regional rule exposure
 * into unified hybrid hazard insights.
 */
export function buildHybridInsights({ mlResult, regional, lat, lon }) {
  const rfProb = mlResult?.rain_probability?.random_forest ?? null;
  const lrProb = mlResult?.rain_probability?.logistic_regression ?? null;
  const mlSignal = Boolean(mlResult?.ml_rain_signal);
  const persistenceEvent = Boolean(mlResult?.persistence_event);

  const next6hRulePeak = (regional?.timeline || []).slice(0, 6).reduce((best, h) => {
    const sev = h?.severity || 'low';
    return LEVELS.indexOf(sev) > LEVELS.indexOf(best) ? sev : best;
  }, 'low');

  const ruleWet = LEVELS.indexOf(next6hRulePeak) >= 1;
  let agreement = 'aligned-dry';
  if (mlSignal && ruleWet) agreement = 'aligned-wet';
  else if (mlSignal && !ruleWet) agreement = 'ml-early-warning';
  else if (!mlSignal && ruleWet) agreement = 'rule-driven';

  const regionalSev = regional?.severity || 'low';
  const mlSev = rfProb != null && rfProb >= 0.7 ? 'high' : mlSignal ? 'moderate' : 'low';
  const combinedIdx = Math.max(LEVELS.indexOf(regionalSev), LEVELS.indexOf(mlSev));
  const combinedSeverity = LEVELS[combinedIdx] ?? regionalSev;

  const insights = [];
  if (rfProb != null) {
    const pct = Math.round(rfProb * 100);
    const lrPct = lrProb != null ? Math.round(lrProb * 100) : null;
    const statusText = mlSignal ? 'Rain onset likely (>=1.0 mm next 6h)' : 'Low 6h rainfall likelihood (<1.0 mm)';
    insights.push({
      kind: 'ml-rainfall',
      title: `6h ML rainfall probability: ${pct}%`,
      detail: `${statusText}. Random Forest ${pct}%${lrPct != null ? `, Logistic Regression ${lrPct}%` : ''}; 6h persistence baseline: ${persistenceEvent ? 'wet' : 'dry'}.`,
      severity: mlSev,
    });
  }

  if (mlResult?.anomalies) {
    const notable = Object.entries(mlResult.anomalies)
      .filter(([, v]) => v && v.level !== 'typical')
      .map(([k, v]) => `${k.replace('_2m', '').replace('_10m', '').replace('_msl', '')}: ${v.percentile}th pct (${v.tail}, ${v.level})`);
    insights.push({
      kind: 'historical-anomaly',
      title: notable.length ? 'Historical percentile anomalies detected' : 'Within 2020–2023 climatological range',
      detail: notable.length
        ? `Relative to ${mlResult.nearest_training_site} monthly ERA5 distribution: ${notable.join('; ')}.`
        : `Current conditions match typical monthly ERA5 percentiles at ${mlResult.nearest_training_site} (${mlResult.distance_km} km).`,
      severity: notable.some((s) => s.includes('exceptional')) ? 'high' : notable.length ? 'moderate' : 'low',
    });
  } else if (mlResult?.nearest_training_site) {
    insights.push({
      kind: 'historical-anomaly',
      title: 'Local anomaly baseline out of range',
      detail: `Selected coordinates are ${mlResult.distance_km} km from ${mlResult.nearest_training_site} (>10 km reference radius), so local empirical percentiles are withheld.`,
      severity: 'low',
    });
  }

  if (regional?.profile) {
    insights.push({
      kind: 'regional-fusion',
      title: `${regional.profile.name} exposure (${agreement.replace(/-/g, ' ')})`,
      detail:
        agreement === 'ml-early-warning'
          ? `ML flags elevated 6h rainfall probability before local NWP hourly rules peak. ${regional.profile.exposure}`
          : agreement === 'aligned-wet'
            ? `Both ML rainfall probability and regional hazard rules indicate active rain exposure. ${regional.profile.exposure}`
            : regional.profile.exposure,
      severity: combinedSeverity,
    });
  }

  return {
    status: 'healthy',
    available: true,
    mode: 'hybrid-ml',
    version: mlResult.version,
    experimental: Boolean(mlResult.experimental),
    location: { latitude: lat, longitude: lon },
    asOf: mlResult.as_of,
    targetEnd: mlResult.target_end,
    target: mlResult.target,
    sixHourRainfall: {
      probability: Number(rfProb.toFixed(4)),
      randomForestProbability: Number(rfProb.toFixed(4)),
      logisticRegressionProbability: lrProb != null ? Number(lrProb.toFixed(4)) : null,
      threshold: mlResult.threshold ?? 0.396,
      persistenceEvent,
      signal: mlSignal,
      source: `Python FastAPI (${mlResult.version})`,
    },
    nearestTrainingSite: mlResult.nearest_training_site,
    distanceKm: mlResult.distance_km,
    siteBenchmark: mlResult.site_benchmark ?? null,
    anomalies: mlResult.anomalies ?? null,
    regionalExposure: regional?.profile ?? null,
    combinedSeverity,
    agreement,
    insights,
  };
}

/**
 * Assess hybrid ML + regional intelligence with caching and clean fallback.
 */
export async function assessHybrid(weather, regional, lat, lon, countryCode = '') {
  if (!isInsideIndiaEnvelope(lat, lon)) {
    return buildRuleFallback(weather, regional, lat, lon, 'Coordinates outside India ML coverage envelope (6–38°N, 68–98°E)');
  }

  const windowPayload = extractMlHistoryWindow(weather);
  if (!windowPayload) {
    return buildRuleFallback(weather, regional, lat, lon, '24-hour causal weather history unavailable');
  }

  const stamp = weather?.current?.time?.slice(0, 13) || 'latest';
  const cacheKey = `ml:predict:${lat.toFixed(3)}:${lon.toFixed(3)}:${stamp}`;

  try {
    const mlResult = await cache.getOrFetch(cacheKey, config.cacheTTL.ml, async () => {
      await waitForLocalMlReady(Math.min(4500, config.mlTimeoutMs));
      const response = await fetch(`${config.mlServiceUrl}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ latitude: lat, longitude: lon, hourly: windowPayload }),
        signal: AbortSignal.timeout(config.mlTimeoutMs),
      });
      if (!response.ok) {
        const text = await response.text().catch(() => '');
        throw new Error(`ML service HTTP ${response.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
      }
      return response.json();
    });

    return buildHybridInsights({ mlResult, regional, lat, lon, countryCode });
  } catch (err) {
    logger.warn(`ML inference fallback activated: ${err.message}`);
    return buildRuleFallback(weather, regional, lat, lon, err.message);
  }
}

/**
 * Fetch evaluation & explainability metadata from FastAPI, falling back to local
 * Phase 4 `evaluation.json` when FastAPI is offline.
 */
export async function getModelMetadata() {
  const cached = cache.get('ml:metadata:v2');
  if (cached) return cached;

  try {
    await waitForLocalMlReady(Math.min(4500, config.mlTimeoutMs));
    const response = await fetch(`${config.mlServiceUrl}/metadata`, {
      signal: AbortSignal.timeout(config.mlTimeoutMs),
    });
    if (response.ok) {
      const data = await response.json();
      const payload = { source: 'fastapi', available: true, ...data };
      cache.set('ml:metadata:v2', payload, config.cacheTTL.ml);
      return payload;
    }
  } catch {
    // Fall back to local serialized Phase 4 evaluation report
  }

  if (fs.existsSync(LOCAL_EVAL_PATH)) {
    const evalJson = JSON.parse(fs.readFileSync(LOCAL_EVAL_PATH, 'utf-8'));
    return {
      source: 'local-evaluation-artifact',
      available: false,
      version: evalJson.version,
      target: evalJson.target,
      training_rows: evalJson.training_rows,
      artifact_sha256: evalJson.artifact_sha256,
      evaluation: evalJson,
    };
  }

  return { source: 'unavailable', available: false, error: 'Model metadata unavailable' };
}

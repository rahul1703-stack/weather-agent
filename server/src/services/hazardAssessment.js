/**
 * Shared Hazard Assessment Assembly Service
 * Orchestrates weather loading, disaster feeds (EONET, USGS, GDACS, SACHET),
 * deterministic risk scoring, regional exposure rules, and hybrid India ML.
 */

import { cache } from '../middleware/cache.js';
import { fetchEONETEvents, filterByProximity as filterEONET } from './hazards/eonet.js';
import { fetchUSGSEarthquakes, filterByProximity as filterUSGS } from './hazards/usgs.js';
import { fetchGDACSAlerts, filterByProximity as filterGDACS } from './hazards/gdacs.js';
import { fetchSACHETAlerts, filterByProximity as filterSACHET } from './hazards/sachet.js';
import { computeRiskScores } from './riskEngine.js';
import { getFallbackForecast } from './forecastFallback.js';
import { assessRegion } from './regionalEngine.js';
import { assessHybrid, isInsideIndiaEnvelope } from './hybridAi.js';
import { getHazardWeather, getWeather } from './openMeteo.js';
import { logger } from '../utils/logger.js';

const GLOBAL_HAZARD_TTL_MS = 5 * 60 * 1000;

export async function loadHazardWeather(lat, lon) {
  for (const load of [getHazardWeather, getWeather, getFallbackForecast]) {
    try {
      const weather = await load(lat, lon, 'metric');
      if (Number.isFinite(weather?.current?.temperature_2m) || weather?.hourly?.time?.length) {
        return weather;
      }
    } catch (error) {
      logger.warn(`Hazard weather request failed (${load.name}): ${error.message}`);
    }
  }
  return null;
}

async function fetchProvider(fn, name) {
  const start = Date.now();
  try {
    const data = await fn();
    return { data: Array.isArray(data) ? data : [], status: 'healthy', latencyMs: Date.now() - start };
  } catch (err) {
    logger.warn(`Provider ${name} fetch warning: ${err.message}`);
    return { data: [], status: 'degraded', error: err.message, latencyMs: Date.now() - start };
  }
}

export async function assembleHazardAssessment({ lat, lon, countryCode = '' }) {
  const isIndia = countryCode.toUpperCase() === 'IN';
  const nowIso = new Date().toISOString();

  const [eonetRes, usgsRes, gdacsRes, sachetRes, weather] = await Promise.all([
    fetchProvider(() => cache.getOrFetch('upstream:hazards:eonet', GLOBAL_HAZARD_TTL_MS, fetchEONETEvents), 'EONET'),
    fetchProvider(() => cache.getOrFetch('upstream:hazards:usgs', GLOBAL_HAZARD_TTL_MS, fetchUSGSEarthquakes), 'USGS'),
    fetchProvider(() => cache.getOrFetch('upstream:hazards:gdacs', GLOBAL_HAZARD_TTL_MS, fetchGDACSAlerts), 'GDACS'),
    isIndia
      ? fetchProvider(() => cache.getOrFetch('upstream:hazards:sachet', GLOBAL_HAZARD_TTL_MS, fetchSACHETAlerts), 'SACHET')
      : Promise.resolve({ data: [], status: 'inactive' }),
    loadHazardWeather(lat, lon),
  ]);

  const eonetNearby = filterEONET(eonetRes.data, lat, lon, 1000);
  const usgsNearby = filterUSGS(usgsRes.data, lat, lon, 500);
  const gdacsNearby = filterGDACS(gdacsRes.data, lat, lon, 1500);
  const sachetNearby = isIndia ? filterSACHET(sachetRes.data, lat, lon, 500) : [];

  const degraded = [eonetRes, usgsRes, gdacsRes, sachetRes].some((p) => p.status === 'degraded');
  const riskResult = computeRiskScores(
    weather,
    {
      eonet: eonetNearby,
      usgs: usgsRes.status === 'healthy' ? usgsNearby : null,
      degraded,
      gdacs: gdacsNearby,
      sachet: sachetNearby,
    },
    lat,
    lon,
    countryCode
  );

  let regional;
  try {
    regional = assessRegion(weather, lat, lon, countryCode);
  } catch (error) {
    logger.warn('Regional assessment unavailable:', error.message);
    regional = assessRegion(null, lat, lon, countryCode);
  }

  const hybrid = await assessHybrid(weather, regional, lat, lon, countryCode);

  const allHazards = [
    ...eonetNearby.map((e) => ({ ...e, sourceType: 'eonet' })),
    ...usgsNearby.map((e) => ({ ...e, sourceType: 'usgs' })),
    ...gdacsNearby.map((e) => ({ ...e, sourceType: 'gdacs' })),
    ...sachetNearby.map((e) => ({ ...e, sourceType: 'sachet' })),
  ].sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

  const providerHealth = {
    weather: {
      name: weather?.source === 'accuweather' ? 'AccuWeather' : 'Open-Meteo',
      status: weather?.current && weather?.hourly?.time?.length ? 'healthy' : 'degraded',
    },
    eonet: { name: 'NASA EONET', status: eonetRes.status, count: eonetNearby.length, fetchedAt: nowIso, ...(eonetRes.error ? { error: eonetRes.error } : {}) },
    usgs: { name: 'USGS Earthquakes', status: usgsRes.status, count: usgsNearby.length, fetchedAt: nowIso, ...(usgsRes.error ? { error: usgsRes.error } : {}) },
    gdacs: { name: 'GDACS Alerts', status: gdacsRes.status, count: gdacsNearby.length, fetchedAt: nowIso, ...(gdacsRes.error ? { error: gdacsRes.error } : {}) },
    sachet: { name: 'NDMA SACHET', status: isIndia ? sachetRes.status : 'inactive', count: sachetNearby.length, fetchedAt: nowIso, ...(isIndia && sachetRes.error ? { error: sachetRes.error } : {}) },
    ml: { name: 'SkyGuard ML (India v2)', status: hybrid.available ? 'healthy' : 'fallback', mode: hybrid.mode },
  };

  const mlWarmingFallback = isInsideIndiaEnvelope(lat, lon, countryCode) && !hybrid.available;
  const hasDegradedProvider = Object.values(providerHealth).some((p) => p.status === 'degraded');
  const shouldSkipCache =
    hasDegradedProvider || riskResult.meta.incomplete || regional.status === 'unavailable' || mlWarmingFallback;

  return {
    weather,
    shouldSkipCache,
    payload: {
      hazards: allHazards,
      regional,
      hybrid,
      riskScores: riskResult.scores,
      categoryTiers: riskResult.categoryTiers,
      overallScore: riskResult.overallScore,
      overallTier: riskResult.overallTier,
      officialWarnings: riskResult.officialWarnings,
      providerHealth,
      counts: {
        eonet: eonetNearby.length,
        usgs: usgsNearby.length,
        gdacs: gdacsNearby.length,
        sachet: sachetNearby.length,
        total: allHazards.length,
      },
      meta: {
        ...riskResult.meta,
        cachedAt: nowIso,
        source: 'EONET + USGS + GDACS' + (isIndia ? ' + SACHET/NDMA' : ''),
      },
    },
  };
}

/**
 * GET /api/hazards — Aggregated hazard data + risk scores
 * Fetches from EONET, USGS, GDACS, and SACHET (India only),
 * runs the deterministic risk engine, and returns unified response with provider health.
 */

import express from 'express';
import { cache, createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

import { fetchEONETEvents, filterByProximity as filterEONET } from '../services/hazards/eonet.js';
import { fetchUSGSEarthquakes, filterByProximity as filterUSGS } from '../services/hazards/usgs.js';
import { fetchGDACSAlerts, filterByProximity as filterGDACS } from '../services/hazards/gdacs.js';
import { fetchSACHETAlerts, filterByProximity as filterSACHET } from '../services/hazards/sachet.js';
import { computeRiskScores, simulateWeather } from '../services/riskEngine.js';
import { getFallbackForecast } from '../services/forecastFallback.js';
import { assessRegion } from '../services/regionalEngine.js';
import { assessHybrid, isInsideIndiaEnvelope } from '../services/hybridAi.js';
import { getHazardWeather, getWeather } from '../services/openMeteo.js';

const router = express.Router();

// Prefer the extended forecast. Reuse the regular forecast cache and the same
// metric backup as /weather if the extended request fails.
async function loadHazardWeather(lat, lon) {
  for (const load of [getHazardWeather, getWeather, getFallbackForecast]) {
    try {
      const weather = await load(lat, lon, 'metric');
      if (Number.isFinite(weather?.current?.temperature_2m) || weather?.hourly?.time?.length) return weather;
    } catch (error) {
      logger.warn(`Hazard weather request failed (${load.name}): ${error.message}`);
    }
  }
  return null;
}

/**
 * GET /api/hazards?lat=XX.XX&lon=XX.XX&country_code=IN
 */
router.get('/', createCacheMiddleware(config.cacheTTL.hazards), async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    const countryCode = req.query.country_code || '';

    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude' });
    }

    const isIndia = countryCode.toUpperCase() === 'IN';
    const nowIso = new Date().toISOString();

    logger.info(`Hazards request: lat=${lat}, lon=${lon}, country=${countryCode}`);

    // Helper for robust per-provider health & freshness tracking
    const fetchProvider = async (fn, name) => {
      const start = Date.now();
      try {
        const data = await fn();
        return { data: Array.isArray(data) ? data : [], status: 'healthy', latencyMs: Date.now() - start };
      } catch (err) {
        logger.warn(`Provider ${name} fetch warning: ${err.message}`);
        return { data: [], status: 'degraded', error: err.message, latencyMs: Date.now() - start };
      }
    };

    const GLOBAL_HAZARD_TTL_MS = 5 * 60 * 1000;
    // Fetch all data sources in parallel with shared upstream feed caching & error boundaries
    const [eonetRes, usgsRes, gdacsRes, sachetRes, weather] = await Promise.all([
      fetchProvider(() => cache.getOrFetch('upstream:hazards:eonet', GLOBAL_HAZARD_TTL_MS, fetchEONETEvents), 'EONET'),
      fetchProvider(() => cache.getOrFetch('upstream:hazards:usgs', GLOBAL_HAZARD_TTL_MS, fetchUSGSEarthquakes), 'USGS'),
      fetchProvider(() => cache.getOrFetch('upstream:hazards:gdacs', GLOBAL_HAZARD_TTL_MS, fetchGDACSAlerts), 'GDACS'),
      isIndia
        ? fetchProvider(() => cache.getOrFetch('upstream:hazards:sachet', GLOBAL_HAZARD_TTL_MS, fetchSACHETAlerts), 'SACHET')
        : Promise.resolve({ data: [], status: 'inactive' }),
      loadHazardWeather(lat, lon),
    ]);

    // Filter by proximity to user location
    const eonetNearby = filterEONET(eonetRes.data, lat, lon, 1000);
    const usgsNearby = filterUSGS(usgsRes.data, lat, lon, 500);
    const gdacsNearby = filterGDACS(gdacsRes.data, lat, lon, 1500);
    const sachetNearby = isIndia ? filterSACHET(sachetRes.data, lat, lon, 500) : [];

    const degraded = [eonetRes, usgsRes, gdacsRes, sachetRes].some(p => p.status === 'degraded');
    // Compute risk scores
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

    // A regional calculation failure must not suppress event feeds or existing scores.
    let regional;
    try {
      regional = assessRegion(weather, lat, lon, countryCode);
    } catch (error) {
      logger.warn('Regional assessment unavailable:', error.message);
      regional = assessRegion(null, lat, lon, countryCode);
    }

    const hybrid = await assessHybrid(weather, regional, lat, lon, countryCode);

    // Build unified hazard events list for map
    const allHazards = [
      ...eonetNearby.map((e) => ({ ...e, sourceType: 'eonet' })),
      ...usgsNearby.map((e) => ({ ...e, sourceType: 'usgs' })),
      ...gdacsNearby.map((e) => ({ ...e, sourceType: 'gdacs' })),
      ...sachetNearby.map((e) => ({ ...e, sourceType: 'sachet' })),
    ].sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));

    // Per-provider freshness & health metadata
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

    const mlWarmingFallback = isInsideIndiaEnvelope(lat, lon) && !hybrid.available;
    const hasDegradedProvider = Object.values(providerHealth).some((p) => p.status === 'degraded');
    if (hasDegradedProvider || riskResult.meta.incomplete || regional.status === 'unavailable' || mlWarmingFallback) {
      res.setHeader('Cache-Control', 'no-store');
      res.locals.skipCache = true;
    }

    res.json({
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
    });
  } catch (error) {
    logger.error('Hazards route error:', error.message);
    res.status(500).json({
      error: 'Failed to fetch hazard data',
    });
  }
});

router.post('/simulate', (req, res) => {
  const ranges = { temperature: [-10, 55], humidity: [0, 100], wind: [0, 200], rainfall: [0, 500] };
  for (const [field, [min, max]] of Object.entries(ranges)) {
    const value = req.body?.[field];
    if (!Number.isFinite(value) || value < min || value > max) {
      return res.status(400).json({ error: 'Invalid ' + field });
    }
  }
  res.json({ mode: 'simulation', scores: simulateWeather(req.body) });
});

export default router;

/**
 * GET /api/intelligence — Combined Hybrid AI (ML + Rule-based Regional Exposure)
 * GET /api/intelligence/model — Phase 4 evaluation metrics, feature importance & limitations
 */

import express from 'express';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { getFallbackForecast } from '../services/forecastFallback.js';
import { getHazardWeather, getWeather } from '../services/openMeteo.js';
import { assessRegion } from '../services/regionalEngine.js';
import { assessHybrid, getModelMetadata, isInsideIndiaEnvelope } from '../services/hybridAi.js';

const router = express.Router();

async function loadWeatherForIntelligence(lat, lon) {
  for (const loader of [getHazardWeather, getWeather, getFallbackForecast]) {
    try {
      const weather = await loader(lat, lon, 'metric');
      if (Number.isFinite(weather?.current?.temperature_2m) || weather?.hourly?.time?.length) {
        return weather;
      }
    } catch (err) {
      logger.warn(`Intelligence weather fetch warning (${loader.name}): ${err.message}`);
    }
  }
  return null;
}

router.get('/model', async (req, res) => {
  try {
    const metadata = await getModelMetadata();
    res.json(metadata);
  } catch (err) {
    logger.error('Model metadata route error:', err.message);
    res.status(500).json({ error: 'Failed to load model metadata' });
  }
});

router.get('/', createCacheMiddleware(config.cacheTTL.hazards), async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    const countryCode = req.query.country_code || '';

    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude' });
    }

    const weather = await loadWeatherForIntelligence(lat, lon);
    let regional;
    try {
      regional = assessRegion(weather, lat, lon, countryCode);
    } catch (err) {
      logger.warn('Regional assessment unavailable in /intelligence:', err.message);
      regional = assessRegion(null, lat, lon, countryCode);
    }

    const hybrid = await assessHybrid(weather, regional, lat, lon, countryCode);
    const mlWarmingFallback = isInsideIndiaEnvelope(lat, lon) && !hybrid.available;
    if (regional.status === 'unavailable' || mlWarmingFallback) {
      res.setHeader('Cache-Control', 'no-store');
      res.locals.skipCache = true;
    }

    res.json({
      location: { latitude: lat, longitude: lon, countryCode },
      generatedAt: new Date().toISOString(),
      hybrid,
      regional,
    });
  } catch (err) {
    logger.error('Hybrid intelligence endpoint error:', err.message);
    res.status(500).json({ error: 'Failed to generate hybrid intelligence assessment' });
  }
});

export default router;

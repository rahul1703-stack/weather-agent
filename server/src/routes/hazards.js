/**
 * GET /api/hazards — Aggregated hazard data + risk scores
 * Fetches from EONET, USGS, GDACS, and SACHET (India only),
 * runs the deterministic risk engine, and returns unified response with provider health.
 */

import express from 'express';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { assembleHazardAssessment } from '../services/hazardAssessment.js';
import { simulateWeather } from '../services/riskEngine.js';

const router = express.Router();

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

    logger.info(`Hazards request: lat=${lat}, lon=${lon}, country=${countryCode}`);

    const { payload, shouldSkipCache } = await assembleHazardAssessment({
      lat,
      lon,
      countryCode,
    });

    if (shouldSkipCache) {
      res.setHeader('Cache-Control', 'no-store');
      res.locals.skipCache = true;
    }

    res.json(payload);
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

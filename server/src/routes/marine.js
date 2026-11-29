import express from 'express';
import { fetchMarineTelemetry } from '../services/marineService.js';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

/**
 * GET /api/marine
 * Query params: lat, lon
 */
router.get('/', createCacheMiddleware(config.cacheTTL.marine || 600000), async (req, res) => {
  try {
    const lat = req.query.lat != null ? parseFloat(req.query.lat) : 28.6139;
    const lon = req.query.lon != null ? parseFloat(req.query.lon) : 77.209;

    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude' });
    }

    const telemetry = await fetchMarineTelemetry(lat, lon);
    if (telemetry?.degraded) {
      res.locals.skipCache = true;
    }
    res.json(telemetry);
  } catch (error) {
    logger.error('Marine route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch marine telemetry' });
  }
});

export default router;

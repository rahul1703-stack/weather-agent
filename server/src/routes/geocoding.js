import express from 'express';
import { searchCity, reverseGeocode } from '../services/geocoding.js';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

/**
 * GET /api/geocoding/reverse
 * Reverse geocodes latitude and longitude into address / city details
 */
router.get('/reverse', createCacheMiddleware(config.cacheTTL.geocoding), async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);

    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Valid lat (-90..90) and lon (-180..180) parameters are required' });
    }

    const data = await reverseGeocode(lat, lon);
    if (data?._isFallback) {
      res.locals.skipCache = true;
    }
    res.json(data);
  } catch (error) {
    logger.error('Reverse geocoding error:', error.message);
    res.status(500).json({ error: 'Failed to reverse geocode coordinates' });
  }
});

/**
 * GET /api/geocoding
 * Searches for a location by name
 */
router.get('/', createCacheMiddleware(config.cacheTTL.geocoding), async (req, res) => {
  try {
    const { q } = req.query;

    if (!q || typeof q !== 'string' || q.trim() === '' || q.trim().length > 120) {
      return res.status(400).json({ error: 'Query parameter "q" must be 1–120 characters' });
    }

    const data = await searchCity(q.trim());
    res.json(data);
  } catch (error) {
    logger.error('Geocoding route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch geocoding data' });
  }
});

export default router;

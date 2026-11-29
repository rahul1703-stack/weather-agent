import express from 'express';
import { getWeather, getAirQuality } from '../services/openMeteo.js';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

/**
 * GET /api/weather
 * Fetches comprehensive weather data for a given location
 */
router.get('/', createCacheMiddleware(config.cacheTTL.weather), async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lon = parseFloat(req.query.lon);
    const units = req.query.units === 'imperial' ? 'imperial' : 'metric';

    if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Invalid latitude or longitude' });
    }

    const [weather, airQuality] = await Promise.all([
      getWeather(lat, lon, units),
      getAirQuality(lat, lon).catch((err) => {
        logger.warn('Air quality fetch failed, continuing without AQI:', err.message);
        return null;
      })
    ]);

    if (!airQuality) {
      res.locals.skipCache = true;
    }

    res.json({
      current: weather.current,
      hourly: weather.hourly,
      daily: weather.daily,
      airQuality,
      meta: {
        cachedAt: new Date().toISOString(),
        source: 'open-meteo',
        airQualityAvailable: airQuality !== null,
      }
    });
  } catch (error) {
    logger.error('Weather route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch weather data' });
  }
});

export default router;

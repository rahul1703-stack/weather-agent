import express from 'express';
import {
  getAccuWeatherTelemetry,
  getActiveTropicalStorms,
  getAlerts,
  getDailyIndices,
  getHistorical24Hr,
  getLocationKey,
  getMinuteCast,
  getRadarSatImagery,
} from '../services/accuWeather.js';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

function parseCoordinates(req, res) {
  const lat = parseFloat(req.query.lat);
  const lon = parseFloat(req.query.lon);
  if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    res.status(400).json({ error: 'Invalid latitude or longitude' });
    return null;
  }
  return { lat, lon };
}

function getBypassOption(req) {
  return { bypassCache: req.query.refresh === '1' };
}

/**
 * GET /api/accuweather
 * Aggregated AccuWeather telemetry. Optional query params:
 *   - units: 'metric' | 'imperial'
 *   - hours: '72' | '120'
 *   - include: comma-separated 'historical,tropical,imagery' or 'all'
 */
router.get('/', createCacheMiddleware(config.cacheTTL.accuWeather), async (req, res) => {
  try {
    const coords = parseCoordinates(req, res);
    if (!coords) return;

    const units = req.query.units === 'imperial' ? 'imperial' : 'metric';
    const hours = parseInt(req.query.hours, 10) === 120 ? 120 : 72;
    const include = typeof req.query.include === 'string'
      ? req.query.include.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
      : [];

    const telemetry = await getAccuWeatherTelemetry(coords.lat, coords.lon, units, {
      ...getBypassOption(req),
      hours,
      include,
      imagerySize: req.query.size,
    });

    if (!telemetry?.available || telemetry?.partial) {
      res.locals.skipCache = true;
    }

    res.json(telemetry);
  } catch (error) {
    logger.error('AccuWeather route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch AccuWeather telemetry' });
  }
});

/**
 * GET /api/accuweather/minutecast
 */
router.get('/minutecast', createCacheMiddleware(600000), async (req, res) => {
  try {
    const coords = parseCoordinates(req, res);
    if (!coords) return;

    const minutecast = await getMinuteCast(coords.lat, coords.lon, getBypassOption(req));
    if (!minutecast) res.locals.skipCache = true;
    res.json(minutecast || { summary: 'Data unavailable', intervals: [] });
  } catch (error) {
    logger.error('MinuteCast route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch MinuteCast' });
  }
});

/**
 * GET /api/accuweather/alerts
 */
router.get('/alerts', createCacheMiddleware(900000), async (req, res) => {
  try {
    const coords = parseCoordinates(req, res);
    if (!coords) return;

    const opts = getBypassOption(req);
    const loc = await getLocationKey(coords.lat, coords.lon, opts);
    if (!loc) {
      res.locals.skipCache = true;
      return res.json({ available: false, alerts: [] });
    }

    const alerts = await getAlerts(loc.key, opts);
    if (!alerts) res.locals.skipCache = true;
    res.json({ available: alerts !== null, location: loc, alerts: alerts || [] });
  } catch (error) {
    logger.error('AccuWeather alerts route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch AccuWeather alerts' });
  }
});

/**
 * GET /api/accuweather/indices
 */
router.get('/indices', createCacheMiddleware(3600000), async (req, res) => {
  try {
    const coords = parseCoordinates(req, res);
    if (!coords) return;

    const opts = getBypassOption(req);
    const loc = await getLocationKey(coords.lat, coords.lon, opts);
    if (!loc) {
      res.locals.skipCache = true;
      return res.json({ available: false, highlights: [], all: [] });
    }

    const indices = await getDailyIndices(loc.key, opts);
    if (!indices) res.locals.skipCache = true;
    res.json({ available: indices !== null, location: loc, ...(indices || { highlights: [], all: [] }) });
  } catch (error) {
    logger.error('AccuWeather indices route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch AccuWeather indices' });
  }
});

/**
 * GET /api/accuweather/historical
 */
router.get('/historical', createCacheMiddleware(3600000), async (req, res) => {
  try {
    const coords = parseCoordinates(req, res);
    if (!coords) return;

    const isMetric = req.query.units !== 'imperial';
    const opts = getBypassOption(req);
    const loc = await getLocationKey(coords.lat, coords.lon, opts);
    if (!loc) {
      res.locals.skipCache = true;
      return res.json({ available: false, observations: [] });
    }

    const observations = await getHistorical24Hr(loc.key, isMetric, opts);
    if (!observations) res.locals.skipCache = true;
    res.json({ available: observations !== null, location: loc, observations: observations || [] });
  } catch (error) {
    logger.error('AccuWeather historical route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch AccuWeather historical conditions' });
  }
});

/**
 * GET /api/accuweather/tropical
 */
router.get('/tropical', createCacheMiddleware(1800000), async (req, res) => {
  try {
    const storms = await getActiveTropicalStorms(getBypassOption(req));
    if (!storms) res.locals.skipCache = true;
    res.json({ available: storms !== null, storms: storms || [] });
  } catch (error) {
    logger.error('AccuWeather tropical route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch AccuWeather tropical storms' });
  }
});

/**
 * GET /api/accuweather/imagery
 */
router.get('/imagery', createCacheMiddleware(900000), async (req, res) => {
  try {
    const coords = parseCoordinates(req, res);
    if (!coords) return;

    const opts = getBypassOption(req);
    const loc = await getLocationKey(coords.lat, coords.lon, opts);
    if (!loc) {
      res.locals.skipCache = true;
      return res.json({ available: false });
    }

    const imagery = await getRadarSatImagery(loc.key, req.query.size, opts);
    if (!imagery) res.locals.skipCache = true;
    res.json({ available: imagery !== null, location: loc, ...(imagery || {}) });
  } catch (error) {
    logger.error('AccuWeather imagery route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch AccuWeather imagery' });
  }
});

export default router;

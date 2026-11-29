/**
 * GET /api/indian-weather — Express route for IndianAPI.in forecasts
 */

import express from 'express';
import { createCacheMiddleware } from '../middleware/cache.js';
import { config } from '../config.js';
import { logger } from '../utils/logger.js';
import { fetchIndianCityWeather, fetchIndianCitiesList } from '../services/indianApi.js';

const router = express.Router();

/**
 * GET /api/indian-weather/cities
 * Fetch supported Indian cities
 */
router.get('/cities', createCacheMiddleware(86400000), async (req, res) => {
  try {
    const data = await fetchIndianCitiesList();
    if (!data || (Array.isArray(data.cities) && data.cities.length === 0) || Object.keys(data).length === 0) {
      res.locals.skipCache = true;
    }
    res.json(data);
  } catch (error) {
    logger.error('Indian weather cities route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch Indian cities' });
  }
});

/**
 * GET /api/indian-weather?city=Delhi
 */
router.get('/', createCacheMiddleware(config.cacheTTL.indianWeather || 600000), async (req, res) => {
  try {
    const { city } = req.query;

    if (!city || typeof city !== 'string' || city.trim() === '' || city.trim().length > 120) {
      return res.status(400).json({ error: 'Query parameter "city" must be 1–120 characters' });
    }

    const cleanCity = city.trim();
    const weatherData = await fetchIndianCityWeather(cleanCity);
    if (!weatherData?.success) {
      res.locals.skipCache = true;
    }

    res.json(weatherData);
  } catch (error) {
    logger.error('Indian weather route error:', error.message);
    res.status(500).json({ error: 'Failed to fetch Indian weather forecasting data' });
  }
});

export default router;

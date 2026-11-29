/**
 * IndianAPI.in Weather Service Client
 * Aggregates weather & IMD station forecasting data for Indian cities.
 * Uses x-api-key authentication header.
 */

import { config } from '../config.js';
import { logger } from '../utils/logger.js';

const BASE_URL = 'https://weather.indianapi.in';

/**
 * Fetch Indian city weather forecast by city name
 * @param {string} city - Name of the Indian city (e.g. 'Delhi', 'Mumbai', 'Bengaluru')
 * @returns {Promise<Object>} Indian weather forecast payload
 */
export async function fetchIndianCityWeather(city) {
  try {
    const apiKey = config.apiKeys.indianApi;
    if (!apiKey) {
      logger.warn('INDIAN_API_KEY is not configured in server environment');
      return { success: false, error: 'IndianAPI key not configured', city };
    }

    const url = new URL(`${BASE_URL}/india/weather`);
    url.searchParams.append('city', city);

    logger.info(`Fetching IndianAPI weather for city: ${city}`);

    const response = await fetch(url.toString(), {
      headers: {
        'x-api-key': apiKey,
        'User-Agent': 'SkyGuard/1.0',
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      logger.error(`IndianAPI error ${response.status}: ${errText}`);
      throw new Error(`IndianAPI error ${response.status}`);
    }

    const data = await response.json();
    return {
      success: true,
      city,
      data,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    logger.error(`IndianAPI fetch failure for ${city}:`, error.message);
    return {
      success: false,
      city,
      error: error.message,
    };
  }
}

/**
 * Fetch list of supported Indian cities from IndianAPI
 * @returns {Promise<Array>} List of available Indian cities & stations
 */
export async function fetchIndianCitiesList() {
  try {
    const apiKey = config.apiKeys.indianApi;
    if (!apiKey) return { cities: [] };

    const response = await fetch(`${BASE_URL}/india/cities`, {
      headers: {
        'x-api-key': apiKey,
        'User-Agent': 'SkyGuard/1.0',
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) return { cities: [] };
    const data = await response.json();
    return data;
  } catch (error) {
    logger.error('IndianAPI cities list fetch error:', error.message);
    return { cities: [] };
  }
}

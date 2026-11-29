import { logger } from '../utils/logger.js';

/**
 * Search city using Open-Meteo Geocoding API
 * @param {string} query - The city name to search for
 * @returns {Promise<{results: any[]}>} Search results containing matched locations
 */
export async function searchCity(query) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.searchParams.append('name', query);
  url.searchParams.append('count', '8');
  url.searchParams.append('language', 'en');
  url.searchParams.append('format', 'json');

  const response = await fetch(url.toString(), {
    headers: { 'User-Agent': 'SkyGuard/1.0' },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`Geocoding API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  
  if (!data.results || !Array.isArray(data.results)) {
    return { results: [] };
  }

  return data;
}

/**
 * Reverse geocode latitude & longitude to address/city details
 * @param {number} lat - Latitude
 * @param {number} lon - Longitude
 * @returns {Promise<Object>} Location details (name, admin1, country, country_code)
 */
export async function reverseGeocode(lat, lon) {
  try {
    const url = new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');
    url.searchParams.append('latitude', lat.toString());
    url.searchParams.append('longitude', lon.toString());
    url.searchParams.append('localityLanguage', 'en');

    const response = await fetch(url.toString(), {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(8000),
    });

    if (response.ok) {
      const data = await response.json();
      const name = data.city || data.locality || data.localityInfo?.informative?.[0]?.name || 'Current Location';
      const admin1 = data.principalSubdivision || '';
      const country = data.countryName || '';
      const country_code = data.countryCode || '';

      return {
        name,
        admin1,
        country,
        country_code,
        latitude: lat,
        longitude: lon,
      };
    }

    logger.warn(`Reverse geocode returned HTTP ${response.status}`);
  } catch (err) {
    logger.error('Reverse geocode error:', err.message);
  }

  const fallback = {
    name: 'Current Location',
    latitude: lat,
    longitude: lon,
    country: '',
    country_code: '',
  };
  Object.defineProperty(fallback, '_isFallback', { value: true, enumerable: false });
  return fallback;
}

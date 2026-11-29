/**
 * NASA EONET v3 — Earth Observatory Natural Event Tracker
 * Fetches active natural events (wildfires, severe storms, volcanoes, etc.)
 * No API key required.
 */

import { logger } from '../../utils/logger.js';

const EONET_BASE = 'https://eonet.gsfc.nasa.gov/api/v3/events';

/**
 * Fetch active EONET events from the last 7 days
 * @returns {Promise<Array>} Parsed event objects
 */
export async function fetchEONETEvents() {
  try {
    const url = `${EONET_BASE}?status=open&days=7&limit=50`;
    const response = await fetch(url, {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(12000),
    });

    if (!response.ok) {
      throw new Error(`EONET API error: ${response.status}`);
    }

    const data = await response.json();

    if (!data.events || !Array.isArray(data.events)) {
      return [];
    }

    return data.events.map((event) => {
      // Get the most recent geometry point
      const latestGeo = event.geometry?.[event.geometry.length - 1];
      const coords = latestGeo?.coordinates; // [lon, lat]

      return {
        id: event.id,
        title: event.title,
        category: event.categories?.[0]?.title || 'Unknown',
        categoryId: event.categories?.[0]?.id || 'unknown',
        source: 'EONET',
        date: latestGeo?.date || event.geometry?.[0]?.date,
        latitude: coords ? coords[1] : null,
        longitude: coords ? coords[0] : null,
        link: event.link || `https://eonet.gsfc.nasa.gov/api/v3/events/${event.id}`,
        magnitudeValue: latestGeo?.magnitudeValue ?? null,
        magnitudeUnit: latestGeo?.magnitudeUnit ?? null,
      };
    }).filter((e) => e.latitude !== null && e.longitude !== null);
  } catch (error) {
    logger.error('EONET fetch error:', error.message);
    throw error;
  }
}

/**
 * Filter EONET events by proximity to a given location
 * @param {Array} events - EONET events
 * @param {number} lat - User latitude
 * @param {number} lon - User longitude
 * @param {number} radiusKm - Search radius in km (default 1000)
 * @returns {Array} Filtered events within radius
 */
export function filterByProximity(events, lat, lon, radiusKm = 1000) {
  return events
    .map((event) => {
      const distance = haversineDistance(lat, lon, event.latitude, event.longitude);
      return { ...event, distanceKm: Math.round(distance) };
    })
    .filter((event) => event.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Haversine distance between two points in km
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * USGS Earthquake Feed Client
 * Fetches recent M2.5+ earthquakes from the USGS GeoJSON feed.
 * No API key required.
 */

import { logger } from '../../utils/logger.js';

const USGS_FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson';

/**
 * Fetch recent earthquakes from USGS
 * @returns {Promise<Array>} Parsed earthquake objects
 */
export async function fetchUSGSEarthquakes() {
  try {
    const response = await fetch(USGS_FEED, {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      throw new Error(`USGS API error: ${response.status}`);
    }

    const data = await response.json();

    if (!data.features || !Array.isArray(data.features)) {
      return [];
    }

    return data.features.map((feature) => {
      const props = feature.properties;
      const coords = feature.geometry?.coordinates; // [lon, lat, depth]

      return {
        id: feature.id,
        title: props.title || props.place || 'Unknown earthquake',
        magnitude: props.mag,
        place: props.place,
        time: props.time ? new Date(props.time).toISOString() : null,
        source: 'USGS',
        category: 'Earthquake',
        latitude: coords ? coords[1] : null,
        longitude: coords ? coords[0] : null,
        depth: coords ? coords[2] : null,
        tsunami: props.tsunami === 1,
        alert: props.alert, // green, yellow, orange, red
        significance: props.sig,
        link: props.url || `https://earthquake.usgs.gov/earthquakes/eventpage/${feature.id}`,
      };
    }).filter((e) => e.latitude !== null && e.longitude !== null);
  } catch (error) {
    logger.error('USGS fetch error:', error.message);
    throw error;
  }
}

/**
 * Filter earthquakes by proximity and return with distance
 * @param {Array} quakes - USGS earthquake objects
 * @param {number} lat - User latitude
 * @param {number} lon - User longitude
 * @param {number} radiusKm - Search radius in km (default 500)
 * @returns {Array} Nearby earthquakes sorted by distance
 */
export function filterByProximity(quakes, lat, lon, radiusKm = 500) {
  return quakes
    .map((quake) => {
      const distance = haversineDistance(lat, lon, quake.latitude, quake.longitude);
      return { ...quake, distanceKm: Math.round(distance) };
    })
    .filter((q) => q.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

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

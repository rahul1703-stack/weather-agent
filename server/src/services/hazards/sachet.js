/**
 * India SACHET / NDMA CAP Feed Parser
 * Fetches official disaster warnings from India's National Disaster Management Authority.
 * Parses Common Alerting Protocol (CAP) XML.
 * No API key required. Only activated for India locations (country_code === 'IN').
 *
 * NOTE: SACHET feed availability can be intermittent. The service gracefully
 * returns an empty array if the feed is unreachable.
 */

import { logger } from '../../utils/logger.js';

// SACHET CAP feed endpoints (try multiple)
const SACHET_FEEDS = [
  'https://sachet.ndma.gov.in/cap_public_website/FetchAllAlertDetails',
  'https://nidm.gov.in/cap/cap_feed.xml',
];

/**
 * Fetch and parse SACHET/NDMA alerts for India
 * @returns {Promise<Array>} Parsed alert objects
 */
export async function fetchSACHETAlerts() {
  let lastError = null;

  for (const feedUrl of SACHET_FEEDS) {
    try {
      const response = await fetch(feedUrl, {
        headers: { 'User-Agent': 'SkyGuard/1.0' },
        signal: AbortSignal.timeout(12000),
      });

      if (!response.ok) {
        lastError = new Error(`SACHET feed ${feedUrl} returned ${response.status}`);
        continue;
      }

      const contentType = response.headers.get('content-type') || '';

      if (contentType.includes('json')) {
        const data = await response.json();
        return parseJSONAlerts(data);
      } else {
        const xml = await response.text();
        return parseCAPXML(xml);
      }
    } catch (error) {
      lastError = error;
      logger.warn(`SACHET feed ${feedUrl} unavailable:`, error.message);
      continue;
    }
  }

  logger.warn('All SACHET feeds unavailable');
  throw lastError || new Error('All SACHET feeds unavailable');
}

/**
 * Extract coordinates from either explicit lat/lon fields or NDMA SACHET "lon,lat" centroid string
 */
function extractJSONCoordinates(alert) {
  let lat = parseFloat(alert.latitude ?? alert.lat);
  let lon = parseFloat(alert.longitude ?? alert.lng ?? alert.lon);

  if ((isNaN(lat) || isNaN(lon)) && typeof alert.centroid === 'string') {
    const parts = alert.centroid.split(',').map((s) => parseFloat(s.trim()));
    if (parts.length >= 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      lon = parts[0];
      lat = parts[1];
    }
  }

  if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }

  return { lat, lon };
}

/**
 * Parse JSON response from SACHET API
 */
function parseJSONAlerts(data) {
  if (!data || !Array.isArray(data)) return [];

  return data
    .map((alert) => {
      const coords = extractJSONCoordinates(alert);
      if (!coords) return null;

      const eventType = alert.disaster_type || alert.event || alert.headline || alert.alert_type || 'NDMA Warning';
      const severityInput = alert.severity_color || alert.severity_level || alert.severity;
      const areaDesc = alert.area_description || alert.areaDesc || alert.area || '';
      const message = alert.warning_message || alert.description || alert.instruction || '';

      return {
        id: String(alert.identifier || alert.alert_id || alert.id || `sachet-${alert.alert_id_sdma_autoinc || Date.now()}`),
        title: areaDesc ? `${eventType} — ${areaDesc}` : eventType,
        description: message,
        category: mapSACHETCategory(eventType),
        source: alert.alert_source || 'SACHET/NDMA',
        date: alert.effective_start_time || alert.effective || alert.sent || alert.onset || new Date().toISOString(),
        expires: alert.effective_end_time || alert.expires || null,
        latitude: coords.lat,
        longitude: coords.lon,
        severity: mapSACHETSeverity(severityInput),
        urgency: alert.severity_level || alert.urgency || 'Unknown',
        certainty: alert.certainty || 'Unknown',
        originalSeverity: severityInput,
        alertLevel: mapSeverityToTier(severityInput),
        areaDesc,
        instruction: alert.instruction || message,
        link: 'https://sachet.ndma.gov.in',
        isOfficial: true,
      };
    })
    .filter(Boolean);
}

/**
 * Parse CAP XML alerts
 */
function parseCAPXML(xml) {
  const alerts = [];
  const alertRegex = /<alert>([\s\S]*?)<\/alert>/gi;
  let match;

  while ((match = alertRegex.exec(xml)) !== null) {
    const alertXml = match[1];
    const infoMatch = alertXml.match(/<info>([\s\S]*?)<\/info>/i);
    if (!infoMatch) continue;

    const infoXml = infoMatch[1];
    const areaMatch = infoXml.match(/<area>([\s\S]*?)<\/area>/i);

    let latitude = null, longitude = null;

    if (areaMatch) {
      const circleMatch = areaMatch[1].match(/<circle>([\d.\-]+),([\d.\-]+)\s/i);
      const polygonMatch = areaMatch[1].match(/<polygon>([\d.\-]+),([\d.\-]+)/i);

      if (circleMatch) {
        latitude = parseFloat(circleMatch[1]);
        longitude = parseFloat(circleMatch[2]);
      } else if (polygonMatch) {
        latitude = parseFloat(polygonMatch[1]);
        longitude = parseFloat(polygonMatch[2]);
      }
    }

    if (latitude === null || longitude === null) continue;

    const event = extractTag(infoXml, 'event');
    const severity = extractTag(infoXml, 'severity');

    alerts.push({
      id: extractTag(alertXml, 'identifier') || `sachet-cap-${alerts.length}`,
      title: extractTag(infoXml, 'headline') || event || 'NDMA Alert',
      description: extractTag(infoXml, 'description'),
      category: mapSACHETCategory(event),
      source: 'SACHET/NDMA',
      date: extractTag(alertXml, 'sent') || new Date().toISOString(),
      expires: extractTag(infoXml, 'expires'),
      latitude,
      longitude,
      severity: mapSACHETSeverity(severity),
      urgency: extractTag(infoXml, 'urgency'),
      certainty: extractTag(infoXml, 'certainty'),
      originalSeverity: severity,
      alertLevel: mapSeverityToTier(severity),
      areaDesc: areaMatch ? extractTag(areaMatch[1], 'areaDesc') : '',
      instruction: extractTag(infoXml, 'instruction'),
      link: 'https://sachet.ndma.gov.in',
      isOfficial: true,
    });
  }

  return alerts;
}

function mapSACHETCategory(event) {
  const e = (event || '').toLowerCase();
  if (e.includes('cyclone') || e.includes('storm')) return 'Tropical Cyclone';
  if (e.includes('fire')) return 'Wildfire';
  if (e.includes('flood')) return 'Flood';
  if (e.includes('earthquake') || e.includes('seismic')) return 'Earthquake';
  if (e.includes('heat') || e.includes('heatwave')) return 'Heatwave';
  if (e.includes('rain') || e.includes('rainfall')) return 'Heavy Rainfall';
  if (e.includes('thunder') || e.includes('lightning')) return 'Thunderstorm';
  if (e.includes('tsunami')) return 'Tsunami';
  if (e.includes('landslide')) return 'Landslide';
  if (e.includes('cold') || e.includes('frost')) return 'Cold Wave';
  if (e.includes('fog')) return 'Dense Fog';
  return 'Weather Warning';
}

function mapSACHETSeverity(severity) {
  const s = (severity || '').toLowerCase();
  if (s === 'extreme' || s === 'red') return 95;
  if (s === 'severe' || s === 'orange') return 70;
  if (s === 'moderate' || s === 'yellow' || s === 'likely') return 50;
  if (s === 'minor' || s === 'green') return 25;
  return 40;
}

function mapSeverityToTier(severity) {
  const s = (severity || '').toLowerCase();
  if (s === 'extreme' || s === 'red') return 'Red';
  if (s === 'severe' || s === 'orange') return 'Orange';
  if (s === 'moderate' || s === 'yellow' || s === 'likely') return 'Yellow';
  return 'Green';
}

function extractTag(xml, tag) {
  const regex = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?(.*?)(?:\\]\\]>)?<\\/${tag}>`, 'is');
  const match = xml.match(regex);
  return match ? match[1].trim() : '';
}

/**
 * Filter SACHET alerts by proximity
 */
export function filterByProximity(alerts, lat, lon, radiusKm = 500) {
  const now = Date.now();
  return alerts
    .filter(alert => {
      // Indian SACHET timestamps may use "Wed Dec 23 15:12:00 IST 2026".
      const expiry = Date.parse(String(alert.expires ?? '').replace(' IST ', ' GMT+0530 '));
      return !Number.isFinite(expiry) || expiry > now;
    })
    .map((alert) => {
      const distance = haversineDistance(lat, lon, alert.latitude, alert.longitude);
      return { ...alert, distanceKm: Math.round(distance) };
    })
    .filter((a) => a.distanceKm <= radiusKm)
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

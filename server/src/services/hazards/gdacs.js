/**
 * GDACS — Global Disaster Alerting Coordination System
 * Fetches active disaster alerts from GDACS RSS/GeoRSS feed.
 * No API key required.
 */

import { logger } from '../../utils/logger.js';

const GDACS_RSS = 'https://www.gdacs.org/xml/rss.xml';

// GDACS event type codes
const EVENT_TYPE_MAP = {
  EQ: 'Earthquake',
  TC: 'Tropical Cyclone',
  FL: 'Flood',
  VO: 'Volcano',
  DR: 'Drought',
  WF: 'Wildfire',
  TS: 'Tsunami',
};

// GDACS alert level mapping
const ALERT_LEVEL_MAP = {
  Green: { tier: 'green', severity: 15 },
  Orange: { tier: 'orange', severity: 60 },
  Red: { tier: 'red', severity: 90 },
};

/**
 * Fetch and parse GDACS RSS feed
 * Uses regex-based XML parsing to avoid extra dependencies
 * @returns {Promise<Array>} Parsed GDACS alert objects
 */
export async function fetchGDACSAlerts() {
  try {
    const response = await fetch(GDACS_RSS, {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      throw new Error(`GDACS RSS error: ${response.status}`);
    }

    const xml = await response.text();
    return parseGDACSXML(xml);
  } catch (error) {
    logger.error('GDACS fetch error:', error.message);
    throw error;
  }
}

/**
 * Parse GDACS RSS XML into structured objects using regex
 * @param {string} xml - Raw XML string
 * @returns {Array} Parsed alert objects
 */
function parseGDACSXML(xml) {
  const items = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match;

  while ((match = itemRegex.exec(xml)) !== null) {
    const itemXml = match[1];

    const title = extractTag(itemXml, 'title');
    const description = extractTag(itemXml, 'description');
    const link = extractTag(itemXml, 'link');
    const pubDate = extractTag(itemXml, 'pubDate');
    const eventType = extractTag(itemXml, 'gdacs:eventtype');
    const alertLevel = extractTag(itemXml, 'gdacs:alertlevel');
    const severity = extractTag(itemXml, 'gdacs:severity');
    const country = extractTag(itemXml, 'gdacs:country');
    const eventId = extractTag(itemXml, 'gdacs:eventid');

    // Extract coordinates from geo:Point or gdacs:cap
    let latitude = null;
    let longitude = null;

    const latMatch = itemXml.match(/<geo:lat>([\d.\-]+)<\/geo:lat>/i);
    const lonMatch = itemXml.match(/<geo:long>([\d.\-]+)<\/geo:long>/i);

    if (latMatch && lonMatch) {
      latitude = parseFloat(latMatch[1]);
      longitude = parseFloat(lonMatch[1]);
    } else {
      // Try georss:point format: "lat lon"
      const pointMatch = itemXml.match(/<georss:point>([\d.\-]+)\s+([\d.\-]+)<\/georss:point>/i);
      if (pointMatch) {
        latitude = parseFloat(pointMatch[1]);
        longitude = parseFloat(pointMatch[2]);
      }
    }

    if (latitude === null || longitude === null) continue;

    const alertInfo = ALERT_LEVEL_MAP[alertLevel] || { tier: 'green', severity: 10 };

    items.push({
      id: eventId || `gdacs-${items.length}`,
      title: cleanHTML(title),
      description: cleanHTML(description),
      category: EVENT_TYPE_MAP[eventType] || eventType || 'Unknown',
      categoryCode: eventType,
      source: 'GDACS',
      date: pubDate || null,
      latitude,
      longitude,
      alertLevel: alertLevel || 'Green',
      alertTier: alertInfo.tier,
      baseSeverity: alertInfo.severity,
      severityText: cleanHTML(severity || ''),
      country: cleanHTML(country || ''),
      link: decodeEntities(link) || 'https://www.gdacs.org',
    });
  }

  return items;
}

/**
 * Filter GDACS alerts by proximity
 */
export function filterByProximity(alerts, lat, lon, radiusKm = 1500) {
  return alerts
    .map((alert) => {
      const distance = haversineDistance(lat, lon, alert.latitude, alert.longitude);
      return { ...alert, distanceKm: Math.round(distance) };
    })
    .filter((a) => a.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

function extractTag(xml, tag) {
  // Handle both <tag>value</tag> and <tag><![CDATA[value]]></tag>
  const regex = new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[)?(.*?)(?:\\]\\]>)?<\\/${tag}>`, 'is');
  const match = xml.match(regex);
  return match ? match[1].trim() : '';
}

function decodeEntities(str) {
  return (str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .trim();
}

function cleanHTML(str) {
  return decodeEntities((str || '').replace(/<[^>]*>/g, ''));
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

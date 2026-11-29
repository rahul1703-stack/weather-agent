import express from 'express';
import { config } from '../config.js';
import { createCacheMiddleware } from '../middleware/cache.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

const ALLOWED_OWM_LAYERS = new Set([
  'pressure_new',
  'clouds_new',
  'precipitation_new',
  'wind_new',
  'temp_new',
]);

const TILE_TTL_MS = 15 * 60 * 1000;
const MAX_TILE_CACHE = 600;
const tileCache = new Map();
const inFlightTiles = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, item] of tileCache.entries()) {
    if (now > item.expiry) tileCache.delete(key);
  }
}, 5 * 60 * 1000).unref();

function getCachedTile(key) {
  const item = tileCache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiry) {
    tileCache.delete(key);
    return null;
  }
  return item.buffer;
}

function setCachedTile(key, buffer) {
  if (tileCache.has(key)) {
    tileCache.delete(key);
  } else if (tileCache.size >= MAX_TILE_CACHE) {
    const oldestKey = tileCache.keys().next().value;
    if (oldestKey !== undefined) tileCache.delete(oldestKey);
  }
  tileCache.set(key, { buffer, expiry: Date.now() + TILE_TTL_MS });
}

async function fetchOWMTile(layer, z, x, y, apiKey) {
  const key = `${layer}/${z}/${x}/${y}`;
  const cached = getCachedTile(key);
  if (cached) return { buffer: cached, hit: true };

  if (inFlightTiles.has(key)) {
    const buf = await inFlightTiles.get(key);
    return { buffer: buf, hit: false };
  }

  const promise = (async () => {
    try {
      const upstreamUrl = `https://tile.openweathermap.org/map/${layer}/${z}/${x}/${y}.png?appid=${encodeURIComponent(apiKey)}`;
      const upstream = await fetch(upstreamUrl, {
        headers: { 'User-Agent': 'SkyGuard/1.0' },
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) return null;
      const buffer = Buffer.from(await upstream.arrayBuffer());
      setCachedTile(key, buffer);
      return buffer;
    } catch (err) {
      logger.warn(`Map tile fetch failed (${key}):`, err.message);
      return null;
    } finally {
      inFlightTiles.delete(key);
    }
  })();

  inFlightTiles.set(key, promise);
  const buffer = await promise;
  return { buffer, hit: false };
}

function latLonToTile(lat, lon, zoom) {
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const latRad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
  return {
    x: ((x % n) + n) % n,
    y: Math.max(0, Math.min(n - 1, y)),
  };
}

/**
 * GET /api/map/rainviewer
 * Returns live & past RainViewer radar tile timestamps (free, no key required).
 */
router.get('/rainviewer', createCacheMiddleware(300000), async (req, res) => {
  try {
    const response = await fetch('https://api.rainviewer.com/public/weather-maps.json', {
      headers: { 'User-Agent': 'SkyGuard/1.0' },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      throw new Error(`RainViewer API error: ${response.status}`);
    }

    const data = await response.json();
    res.json({
      host: data.host || 'https://tilecache.rainviewer.com',
      radar: {
        past: Array.isArray(data.radar?.past) ? data.radar.past : [],
        nowcast: Array.isArray(data.radar?.nowcast) ? data.radar.nowcast : [],
      },
      generated: data.generated || null,
    });
  } catch (error) {
    logger.warn('RainViewer fetch error:', error.message);
    res.locals.skipCache = true;
    res.status(502).json({ error: 'Unable to fetch RainViewer radar frames' });
  }
});

/**
 * GET /api/map/warm?lat=..&lon=..
 * Pre-warms z=4 and z=5 OWM tiles around the user's coordinates in the background
 * so switching between Pressure, Clouds, Wind, Precip, and Temp is instant.
 */
router.get('/warm', async (req, res) => {
  const lat = parseFloat(req.query.lat);
  const lon = parseFloat(req.query.lon);
  const apiKey = config.apiKeys.openWeatherMap;

  if (!apiKey || isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return res.json({ warming: false });
  }

  res.json({ warming: true });

  // Fire-and-forget background tile warm-up at z=5 (center + neighbor)
  const z = 5;
  const center = latLonToTile(lat, lon, z);
  const n = 2 ** z;
  const coords = [
    center,
    { x: (center.x + 1) % n, y: center.y },
    { x: (center.x - 1 + n) % n, y: center.y },
    { x: center.x, y: Math.max(0, center.y - 1) },
    { x: center.x, y: Math.min(n - 1, center.y + 1) },
  ];

  Promise.allSettled(
    Array.from(ALLOWED_OWM_LAYERS).flatMap((layer) =>
      coords.map((c) => fetchOWMTile(layer, z, c.x, c.y, apiKey))
    )
  ).catch(() => {});
});

/**
 * GET /api/map/tiles/:layer/:z/:x/:y.png
 * Cached OpenWeatherMap Weather Map 1.0 tile proxy.
 */
router.get('/tiles/:layer/:z/:x/:y.png', async (req, res) => {
  try {
    const { layer, z, x, y } = req.params;
    const apiKey = config.apiKeys.openWeatherMap;

    if (!apiKey) {
      return res.status(503).json({ error: 'OpenWeatherMap API key not configured' });
    }

    if (!ALLOWED_OWM_LAYERS.has(layer)) {
      return res.status(400).json({ error: 'Unsupported map layer' });
    }

    const zi = Number.parseInt(z, 10);
    const xi = Number.parseInt(x, 10);
    const yi = Number.parseInt(y, 10);

    if (
      Number.isNaN(zi) || Number.isNaN(xi) || Number.isNaN(yi) ||
      zi < 0 || zi > 18 || xi < 0 || yi < 0
    ) {
      return res.status(400).json({ error: 'Invalid tile coordinates' });
    }

    const { buffer, hit } = await fetchOWMTile(layer, zi, xi, yi, apiKey);
    if (!buffer) {
      return res.status(502).end();
    }

    res.set('Content-Type', 'image/png');
    res.set('Cache-Control', 'public, max-age=900');
    res.set('X-Tile-Cache', hit ? 'HIT' : 'MISS');
    res.send(buffer);
  } catch (error) {
    logger.warn('Map tile proxy error:', error.message);
    res.status(502).end();
  }
});

export default router;

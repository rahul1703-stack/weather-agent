const MAX_CACHE_ENTRIES = 500;

/**
 * Simple in-memory TTL cache store
 * @type {Map<string, {data: any, expiry: number}>}
 */
const cacheStore = new Map();

/**
 * Cache utility functions
 */
export const cache = {
  /**
   * Get value from cache
   * @param {string} key - Cache key
   * @returns {any} Data if valid, undefined if expired or missing
   */
  get(key) {
    const item = cacheStore.get(key);
    if (!item) return undefined;
    if (Date.now() > item.expiry) {
      cacheStore.delete(key);
      return undefined;
    }
    return item.data;
  },
  
  /**
   * Set value in cache
   * @param {string} key - Cache key
   * @param {any} data - Data to cache
   * @param {number} ttlMs - Time to live in milliseconds
   */
  set(key, data, ttlMs) {
    if (cacheStore.has(key)) {
      cacheStore.delete(key);
    } else if (cacheStore.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = cacheStore.keys().next().value;
      if (oldestKey !== undefined) {
        cacheStore.delete(oldestKey);
      }
    }
    cacheStore.set(key, {
      data,
      expiry: Date.now() + ttlMs,
    });
  },

  /**
   * Check if cache has valid key
   * @param {string} key - Cache key
   * @returns {boolean} True if cache has key and it's not expired
   */
  has(key) {
    const item = cacheStore.get(key);
    if (!item) return false;
    if (Date.now() > item.expiry) {
      cacheStore.delete(key);
      return false;
    }
    return true;
  },

  /**
   * Delete key from cache
   * @param {string} key - Cache key
   */
  del(key) {
    cacheStore.delete(key);
  },

  /**
   * Clear all cache
   */
  clear() {
    cacheStore.clear();
  },

  /**
   * Deduplicates concurrent upstream fetches and caches non-null results.
   */
  async getOrFetch(key, ttlMs, fetcher, { forceRefresh = false } = {}) {
    if (!forceRefresh) {
      const cached = cache.get(key);
      if (cached !== undefined) return cached;
    }

    const flightKey = forceRefresh ? `${key}::refresh` : key;
    if (inFlight.has(flightKey)) {
      return inFlight.get(flightKey);
    }

    const promise = (async () => {
      const data = await fetcher();
      if (data !== undefined && data !== null) {
        cache.set(key, data, ttlMs);
      }
      return data;
    })().finally(() => {
      inFlight.delete(flightKey);
    });

    inFlight.set(flightKey, promise);
    return promise;
  }
};

const inFlight = new Map();

// Periodic cleanup interval (5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [key, item] of cacheStore.entries()) {
    if (now > item.expiry) {
      cacheStore.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

/**
 * Creates an Express middleware for caching JSON responses based on originalUrl
 * @param {number} ttlMs - Time to live in milliseconds
 * @returns {import('express').RequestHandler} Express middleware
 */
export function createCacheMiddleware(ttlMs) {
  return (req, res, next) => {
    if (req.method !== 'GET') {
      return next();
    }

    const parsedUrl = new URL(req.originalUrl, 'http://localhost');
    const isForceRefresh = parsedUrl.searchParams.get('refresh') === '1';
    parsedUrl.searchParams.delete('refresh');
    parsedUrl.searchParams.sort();

    const key = `${parsedUrl.pathname}${parsedUrl.search}`;
    const cachedData = isForceRefresh ? undefined : cache.get(key);

    if (cachedData !== undefined) {
      res.setHeader('X-Cache', 'HIT');
      res.setHeader('Cache-Control', `public, max-age=${Math.max(1, Math.floor(ttlMs / 1000))}`);
      return res.json(cachedData);
    }
    res.setHeader('X-Cache', 'MISS');

    const originalJson = res.json.bind(res);
    res.json = (body) => {
      const isErrorPayload =
        body &&
        typeof body === 'object' &&
        (body.success === false || body.available === false || body.error);

      if (
        res.statusCode >= 200 &&
        res.statusCode < 300 &&
        !res.locals?.skipCache &&
        !isErrorPayload
      ) {
        cache.set(key, body, ttlMs);
      }
      return originalJson(body);
    };

    next();
  };
}

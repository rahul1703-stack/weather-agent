/**
 * Create a simple per-IP rate limiter middleware
 * @param {Object} options - Limiter options
 * @param {number} [options.windowMs=900000] - Time window in milliseconds
 * @param {number} [options.maxRequests=100] - Max requests per IP in the window
 * @returns {import('express').RequestHandler} Express middleware
 */
export function createRateLimiter({ windowMs = 900000, maxRequests = 100, maxTrackedIps = 10000 } = {}) {
  const store = new Map();

  setInterval(() => {
    const now = Date.now();
    for (const [ip, data] of store.entries()) {
      if (now > data.resetTime) {
        store.delete(ip);
      }
    }
  }, windowMs).unref();

  return (req, res, next) => {
    const ip = req.ip || req.connection?.remoteAddress || 'unknown';
    const now = Date.now();

    let data = store.get(ip);

    if (!data) {
      if (store.size >= maxTrackedIps) {
        const oldestIp = store.keys().next().value;
        if (oldestIp !== undefined) store.delete(oldestIp);
      }
      data = { count: 0, resetTime: now + windowMs };
      store.set(ip, data);
    } else if (now > data.resetTime) {
      data.count = 0;
      data.resetTime = now + windowMs;
    }

    data.count++;

    if (data.count > maxRequests) {
      const retryAfter = Math.ceil((data.resetTime - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({
        error: 'Too many requests',
        retryAfter
      });
    }

    next();
  };
}

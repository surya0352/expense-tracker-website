const { NODE_ENV } = require('../config');

/**
 * Simple in-memory sliding-window rate limiter keyed by IP + route.
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20, message = 'Too many attempts. Please try again later.' } = {}) {
  const hits = new Map();

  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits.entries()) {
      const valid = timestamps.filter((t) => now - t < windowMs);
      if (valid.length === 0) hits.delete(key);
      else hits.set(key, valid);
    }
  }, Math.min(windowMs, 60_000));
  cleanupInterval.unref();

  return (req, res, next) => {
    if (NODE_ENV === 'test' && req.headers['x-enable-rate-limit'] !== '1') {
      return next();
    }
    const now = Date.now();
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const valid = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (valid.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((valid[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({ detail: message });
    }
    valid.push(now);
    hits.set(key, valid);
    return next();
  };
}

module.exports = { createRateLimiter };

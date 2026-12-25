import rateLimit from 'express-rate-limit';
import { SecurityEventModel } from '../models/securityEvent.model.js';

function buildLimiter({ windowMs, max, message, category = 'Rate limit blocks' }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      SecurityEventModel.record({
        category,
        method: req.method,
        path: req.path,
        statusCode: 429,
        ip: req.ip,
        reason: `Exceeded limit (${max} / ${Math.round(windowMs / 60000)}m)`,
      });
      res.status(429).json({ error: message });
    },
  });
}

export const globalApiLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 240,
  message: 'Too many requests from this IP. Please try again shortly.',
});

export const authRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many authentication attempts. Please wait a few minutes and try again.',
  category: 'Auth rate limit blocks',
});

export const uploadRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: 'Too many file uploads. Please wait before trying again.',
  category: 'Upload rate limit blocks',
});

export const aiRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Too many AI analysis requests. Please try again shortly.',
  category: 'Rate limit blocks',
});

export const writeRateLimiter = buildLimiter({
  windowMs: 15 * 60 * 1000,
  max: 60,
  message: 'Too many write actions. Please slow down and try again shortly.',
  category: 'Rate limit blocks',
});

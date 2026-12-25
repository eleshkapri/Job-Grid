import { sanitizeObject } from '../utils/security.js';

export function sanitizeRequestPayload(req, _res, next) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    req.body = sanitizeObject(req.body);
  }

  if (req.params && typeof req.params === 'object') {
    for (const [k, v] of Object.entries(req.params)) {
      if (typeof v === 'string') {
        req.params[k] = v.replace(/[$\0]/g, '');
      }
    }
  }

  next();
}

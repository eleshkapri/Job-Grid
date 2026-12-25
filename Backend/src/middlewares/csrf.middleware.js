import {
  hasExplicitAllowedClientOrigin,
  isAllowedClientOrigin,
  isAllowedExtensionOrigin,
  normalizeOrigin,
} from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../utils/cookies.js';
import { SecurityEventModel } from '../models/securityEvent.model.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Guards cookie-authenticated mutating requests against cross-site request forgery
 * (matching EventCraft's Origin/Referer/Sec-Fetch-Site/X-Requested-With defense).
 */
export function enforceCookieCsrfGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();

  const hasCookieToken = Boolean(req.cookies?.[AUTH_COOKIE_NAME] && typeof req.cookies[AUTH_COOKIE_NAME] === 'string');
  const authHeader = req.headers.authorization;
  const hasBearerHeader = Boolean(
    authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
  );

  // Explicit Bearer-header clients (e.g., Chrome Extension) are not vulnerable to cookie CSRF.
  if (!hasCookieToken || hasBearerHeader) return next();

  // Reject opaque/sandboxed origins such as "Origin: null".
  if (req.headers.origin !== undefined && !isAllowedExtensionOrigin(req.headers.origin) && !normalizeOrigin(req.headers.origin)) {
    SecurityEventModel.record({
      category: 'CSRF / Origin violations',
      method: req.method,
      path: req.path,
      statusCode: 403,
      ip: req.ip,
      reason: 'Opaque or invalid Origin header',
    });
    return res.status(403).json({ error: 'Disallowed request origin.' });
  }

  const candidateOrigin = normalizeOrigin(req.headers.origin) || normalizeOrigin(req.headers.referer);
  const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();

  if (fetchSite === 'cross-site') {
    const isCustomXhr = String(req.headers['x-requested-with'] || '').toLowerCase() === 'xmlhttprequest';
    if (
      !candidateOrigin ||
      !hasExplicitAllowedClientOrigin() ||
      !isAllowedClientOrigin(candidateOrigin) ||
      !isCustomXhr
    ) {
      SecurityEventModel.record({
        category: 'CSRF / Origin violations',
        method: req.method,
        path: req.path,
        statusCode: 403,
        ip: req.ip,
        reason: 'Cross-site cookie mutation rejected',
      });
      return res.status(403).json({ error: 'Cross-site state-changing request rejected.' });
    }
    return next();
  }

  if (candidateOrigin && !isAllowedClientOrigin(candidateOrigin)) {
    SecurityEventModel.record({
      category: 'CSRF / Origin violations',
      method: req.method,
      path: req.path,
      statusCode: 403,
      ip: req.ip,
      reason: 'Unlisted origin on cookie mutation',
    });
    return res.status(403).json({ error: 'Disallowed request origin.' });
  }

  return next();
}

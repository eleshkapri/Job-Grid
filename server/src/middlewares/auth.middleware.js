import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';
import { AUTH_COOKIE_NAME } from '../utils/cookies.js';
import { hashTokenDigest } from '../utils/security.js';
import { TokenBlacklistModel } from '../models/tokenBlacklist.model.js';
import { UserModel } from '../models/user.model.js';
import { SecurityEventModel } from '../models/securityEvent.model.js';

export function extractBearerToken(req) {
  const header = req.headers.authorization;
  if (header && typeof header === 'string' && header.startsWith('Bearer ')) {
    const clean = header.slice(7).trim();
    if (clean) return clean;
  }
  return null;
}

export function extractToken(req) {
  // Prefer explicit Authorization header (Chrome Extension / API clients) over cookie.
  const bearer = extractBearerToken(req);
  if (bearer) return bearer;
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken;
  }
  return null;
}

export function extractAllTokens(req) {
  const tokens = [];
  const bearer = extractBearerToken(req);
  if (bearer) tokens.push(bearer);
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string' && cookieToken !== bearer) {
    tokens.push(cookieToken);
  }
  return tokens;
}

export function authenticateToken(req, res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    } catch (err) {
      const msg =
        err?.name === 'TokenExpiredError'
          ? 'Session expired. Please sign in again.'
          : 'Invalid or expired session token.';
      return res.status(401).json({ error: msg });
    }

    const userId = Number(decoded?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({ error: 'Invalid session claims.' });
    }

    const digest = hashTokenDigest(token);
    if (TokenBlacklistModel.isRevoked(digest)) {
      SecurityEventModel.record({
        category: 'Revoked token attempts',
        method: req.method,
        path: req.path,
        statusCode: 401,
        ip: req.ip,
        reason: 'Presented blacklisted JWT',
      });
      return res.status(401).json({ error: 'Session has been signed out. Please sign in again.' });
    }

    const user = UserModel.findPublicById(userId);
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }
    if (user.is_active === 0) {
      return res.status(403).json({ error: 'This account has been deactivated.' });
    }

    req.user = user;
    req.token = token;
    req.tokenDecoded = decoded;
    return next();
  } catch {
    return res.status(500).json({ error: 'Unable to verify session.' });
  }
}

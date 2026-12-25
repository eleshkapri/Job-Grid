import { isProduction } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'jg_token';

/**
 * Parses a Cookie header without external dependencies, refusing malformed keys.
 */
export function parseCookies(cookieHeader) {
  const result = Object.create(null);
  if (!cookieHeader || typeof cookieHeader !== 'string') return result;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    const rawName = pair.slice(0, eqIdx).trim();
    const rawVal = pair.slice(eqIdx + 1).trim();
    if (!rawName || rawName === '__proto__' || rawName === 'constructor' || rawName === 'prototype') {
      continue;
    }
    try {
      result[rawName] = decodeURIComponent(rawVal);
    } catch {
      result[rawName] = rawVal;
    }
  }
  return result;
}

export function getAuthCookieOptions() {
  const prod = isProduction();
  const configured = String(process.env.COOKIE_SAME_SITE || '').trim().toLowerCase();
  const sameSite =
    configured === 'strict' || configured === 'lax' || configured === 'none'
      ? configured
      : prod
        ? 'none'
        : 'lax';
  // Browsers reject SameSite=None cookies unless Secure is true
  const secure = sameSite === 'none' ? true : prod;
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SERVER_ROOT = path.resolve(__dirname, '../..');

const LOCAL_DEV_ORIGIN_RE =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/;

export function isProduction() {
  return process.env.NODE_ENV === 'production';
}

export function getPort() {
  const raw = Number(process.env.PORT || 3001);
  return Number.isInteger(raw) && raw > 0 && raw < 65536 ? raw : 3001;
}

export function getDbPath() {
  const configured = process.env.DB_PATH;
  if (!configured || !configured.trim()) {
    return path.join(SERVER_ROOT, 'data', 'jobgrid.db');
  }
  return configured === ':memory:' ? ':memory:' : path.resolve(SERVER_ROOT, configured);
}

export function getUploadRoot() {
  const configured = process.env.UPLOAD_DIR;
  if (!configured || !configured.trim()) {
    return path.join(SERVER_ROOT, 'uploads');
  }
  return path.resolve(SERVER_ROOT, configured);
}

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (secret && !secret.startsWith('replace_with')) {
    if (isProduction() && secret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters in production.');
    }
    return secret;
  }
  if (isProduction()) {
    throw new Error('JWT_SECRET must be configured with a strong secret in production.');
  }
  if (!globalThis.__jobGridDevJwtSecret) {
    globalThis.__jobGridDevJwtSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__jobGridDevJwtSecret;
}

export function normalizeOrigin(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== 'string') return '';
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.origin;
    }
  } catch {
    // invalid origin
  }
  return '';
}

export function getAllowedClientOrigins() {
  const configured = [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    ...String(process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '').split(','),
  ]
    .map((val) => normalizeOrigin(val))
    .filter(Boolean);

  if (configured.length === 0) {
    configured.push('http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175');
  }
  return new Set(configured);
}

export function hasExplicitAllowedClientOrigin() {
  return [
    process.env.CLIENT_URL,
    process.env.FRONTEND_URL,
    ...String(process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '').split(','),
  ]
    .map((val) => normalizeOrigin(val))
    .some(Boolean);
}

export function getAllowedExtensionIds() {
  return new Set(
    String(process.env.ALLOWED_EXTENSION_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function isAllowedExtensionOrigin(origin) {
  if (!origin || typeof origin !== 'string' || !origin.startsWith('chrome-extension://')) {
    return false;
  }
  const extId = origin.slice('chrome-extension://'.length).split('/')[0];
  if (!/^[a-p]{32}$/.test(extId)) return false;

  const allowedIds = getAllowedExtensionIds();
  if (allowedIds.size > 0) {
    return allowedIds.has(extId);
  }
  return !isProduction();
}

export function isAllowedClientOrigin(origin) {
  if (!origin) return true;
  if (isAllowedExtensionOrigin(origin)) return true;

  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (getAllowedClientOrigins().has(normalized)) return true;
  if (!isProduction() && LOCAL_DEV_ORIGIN_RE.test(normalized)) return true;
  return false;
}

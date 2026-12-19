import crypto from 'crypto';

const HTML_TAG_RE = /<[^<>]*>/g;
const UNCLOSED_TAG_TAIL_RE = /<[a-z!/][^>]*$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function stripControlChars(str) {
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const code = str.charCodeAt(i);
    if (code >= 32 && (code < 127 || code > 159)) {
      out += str[i];
    } else if (code === 10 || code === 13 || code === 9) {
      out += ' ';
    }
  }
  return out;
}

/**
 * Strips control characters and iteratively removes nested/overlapping HTML tags.
 */
export function sanitizeText(value, maxLength = 500) {
  if (value === null || value === undefined) return '';
  let clean = stripControlChars(String(value));
  let prev = '';
  do {
    prev = clean;
    clean = clean.replace(HTML_TAG_RE, '');
  } while (clean !== prev);
  clean = clean.replace(UNCLOSED_TAG_TAIL_RE, '');
  return clean.trim().slice(0, maxLength);
}

/**
 * Preserves newlines for multi-line fields like summaries/notes while stripping HTML & control chars.
 */
export function sanitizeMultilineText(value, maxLength = 2000) {
  if (value === null || value === undefined) return '';
  let clean = String(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let out = '';
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    if (code === 10 || (code >= 32 && (code < 127 || code > 159))) {
      out += clean[i];
    } else if (code === 9) {
      out += ' ';
    }
  }
  let prev = '';
  do {
    prev = out;
    out = out.replace(HTML_TAG_RE, '');
  } while (out !== prev);
  out = out.replace(UNCLOSED_TAG_TAIL_RE, '');
  return out.trim().slice(0, maxLength);
}

/**
 * Deeply strips prototype-pollution keys and sanitizes string leaves.
 */
export function sanitizeObject(input, depth = 0) {
  if (depth > 8) return undefined;
  if (Array.isArray(input)) {
    return input.slice(0, 100).map((item) => sanitizeObject(item, depth + 1));
  }
  if (input && typeof input === 'object' && !(input instanceof Date) && !Buffer.isBuffer(input)) {
    const clean = {};
    for (const [key, val] of Object.entries(input)) {
      if (FORBIDDEN_KEYS.has(key) || key.includes('\0') || key.startsWith('$')) {
        continue;
      }
      clean[key] = sanitizeObject(val, depth + 1);
    }
    return clean;
  }
  return input;
}

/**
 * Allows only clean http/https URLs without embedded credentials or control characters.
 */
export function sanitizeHttpUrl(url) {
  const raw = String(url || '').trim();
  if (!raw || raw.length > 1024 || /[\r\n\t\0]/.test(raw)) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.href;
  } catch {
    return '';
  }
}

export function hashTokenDigest(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

export function hashClientIp(ip) {
  const salt = globalThis.__jobGridIpSalt || (globalThis.__jobGridIpSalt = crypto.randomBytes(16).toString('hex'));
  return crypto.createHash('sha256').update(`${salt}:${String(ip || 'unknown')}`).digest('hex').slice(0, 16);
}

/**
 * Inspects file magic bytes for genuine PDF, OLE2 DOC, or OOXML DOCX documents.
 * Prevents trivially spoofed Content-Type or filename extensions.
 */
export function detectResumeExtension(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) return null;

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { ext: '.pdf', mime: 'application/pdf' };
  }

  // Legacy DOC (OLE2 Compound File Binary Format): D0 CF 11 E0 A1 B1 1A E1
  if (
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1
  ) {
    return { ext: '.doc', mime: 'application/msword' };
  }

  // DOCX (ZIP container with OOXML entries): PK\x03\x04 + [Content_Types].xml & word/
  if (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04
  ) {
    const asLatin = buffer.toString('latin1');
    if (asLatin.includes('[Content_Types].xml') && asLatin.includes('word/')) {
      return {
        ext: '.docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
    }
  }

  return null;
}

export function isSafeStoredFilename(name) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|doc|docx)$/i.test(
    String(name || '')
  );
}

export function safeJsonParseArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function purgeExpiredRateBuckets(buckets, now = Date.now(), maxCap = 5000) {
  for (const [key, entry] of buckets.entries()) {
    if (!entry || now > entry.resetAt) {
      buckets.delete(key);
    }
  }
  while (buckets.size > maxCap) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

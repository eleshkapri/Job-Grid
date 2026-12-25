import crypto from 'crypto';
import { getDb } from '../config/database.js';

const KEY_RE = /^[A-Za-z0-9._:-]{8,128}$/;
const TTL_SECONDS = 24 * 60 * 60;

function sha256(str) {
  return crypto.createHash('sha256').update(String(str)).digest('hex');
}

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object' && !Buffer.isBuffer(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * Prevents duplicate mutations on retries/double-clicks when clients send `Idempotency-Key`.
 * Scoped strictly per (user_id, method, path) with payload fingerprint validation (409 on reuse mismatch).
 */
export function enforceIdempotency(req, res, next) {
  const rawKey = req.headers['idempotency-key'];
  if (!rawKey) return next();

  const cleanKey = String(rawKey).trim();
  if (!KEY_RE.test(cleanKey)) {
    return res.status(400).json({
      error: 'Idempotency-Key must be 8-128 characters using letters, numbers, ".", "_", ":", or "-".',
    });
  }

  const userId = Number(req.user?.id || 0);
  const pathOnly = String(req.originalUrl || req.path || '').split('?')[0];
  const keyHash = sha256(`${userId}:${req.method}:${pathOnly}:${cleanKey}`);

  const fileHash = req.file?.buffer ? sha256(req.file.buffer) : '';
  const bodyHash = req.body && typeof req.body === 'object' ? stableStringify(req.body) : '';
  const requestHash = sha256(`${bodyHash}|${fileHash}`);

  const db = getDb();
  const nowSec = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM idempotency_keys WHERE expires_at < ?').run(nowSec);

  const existing = db
    .prepare('SELECT request_hash, status_code, response_json FROM idempotency_keys WHERE key_hash = ?')
    .get(keyHash);

  if (existing) {
    if (existing.request_hash !== requestHash) {
      return res.status(409).json({
        error: 'Idempotency-Key was already used with a different request payload.',
      });
    }
    res.setHeader('X-Idempotent-Replay', 'true');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(existing.status_code).send(existing.response_json);
  }

  const origJson = res.json.bind(res);
  res.json = function idempotentJson(payload) {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      try {
        const serialized = JSON.stringify(payload);
        if (serialized.length <= 256 * 1024) {
          db.prepare(`
            INSERT OR IGNORE INTO idempotency_keys (key_hash, user_id, method, path, request_hash, status_code, response_json, expires_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            keyHash,
            userId,
            req.method,
            pathOnly,
            requestHash,
            res.statusCode,
            serialized,
            nowSec + TTL_SECONDS
          );
        }
      } catch {
        // Persistence errors must not block the primary response
      }
    }
    return origJson(payload);
  };

  return next();
}

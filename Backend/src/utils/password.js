import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const ARGON2_MEMORY_KIB = 19456; // OWASP recommended minimum (19 MiB)
const ARGON2_PASSES = 2;
const ARGON2_PARALLELISM = 1;
const ARGON2_TAG_LEN = 32;
const ARGON2_SALT_LEN = 16;

let cachedDummyHash = null;

function argon2Async(password, salt, { memory, passes, parallelism, tagLength }) {
  return new Promise((resolve, reject) => {
    crypto.argon2(
      'argon2id',
      {
        message: password,
        nonce: salt,
        memory,
        passes,
        parallelism,
        tagLength,
      },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey);
      }
    );
  });
}

function encodeB64NoPad(buf) {
  return buf.toString('base64').replace(/=+$/, '');
}

function decodeB64NoPad(str) {
  return Buffer.from(str, 'base64');
}

/**
 * Hashes a password with Node.js 24 native OpenSSL Argon2id in standard PHC format.
 */
export async function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(ARGON2_SALT_LEN);
  const derived = await argon2Async(String(plainPassword), salt, {
    memory: ARGON2_MEMORY_KIB,
    passes: ARGON2_PASSES,
    parallelism: ARGON2_PARALLELISM,
    tagLength: ARGON2_TAG_LEN,
  });
  return `$argon2id$v=19$m=${ARGON2_MEMORY_KIB},t=${ARGON2_PASSES},p=${ARGON2_PARALLELISM}$${encodeB64NoPad(salt)}$${encodeB64NoPad(derived)}`;
}

/**
 * Verifies Argon2id PHC hashes (timing-safe) and transparently verifies legacy bcrypt hashes.
 */
export async function verifyPassword(plainPassword, storedHash) {
  const plain = String(plainPassword || '');
  const hash = String(storedHash || '');
  if (!plain || !hash) return false;

  if (hash.startsWith('$argon2id$')) {
    const parts = hash.split('$');
    // ['', 'argon2id', 'v=19', 'm=...,t=...,p=...', salt, tag]
    if (parts.length !== 6) return false;
    const params = Object.create(null);
    for (const entry of parts[3].split(',')) {
      const [k, v] = entry.split('=');
      params[k] = Number(v);
    }
    const memory = params.m;
    const passes = params.t;
    const parallelism = params.p;
    if (
      !Number.isInteger(memory) || memory < 8192 || memory > 262144 ||
      !Number.isInteger(passes) || passes < 1 || passes > 10 ||
      !Number.isInteger(parallelism) || parallelism < 1 || parallelism > 8
    ) {
      return false;
    }

    const salt = decodeB64NoPad(parts[4]);
    const expected = decodeB64NoPad(parts[5]);
    if (salt.length < 8 || expected.length < 16) return false;

    try {
      const actual = await argon2Async(plain, salt, {
        memory,
        passes,
        parallelism,
        tagLength: expected.length,
      });
      if (actual.length !== expected.length) return false;
      return crypto.timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }

  // Legacy bcrypt ($2a$/$2b$/$2y$) compatibility for existing accounts
  if (/^\$2[aby]\$\d{2}\$/.test(hash)) {
    return bcrypt.compare(plain, hash);
  }

  return false;
}

/**
 * Returns true if the stored hash uses a legacy algorithm (bcrypt) and should be upgraded on login.
 */
export function needsPasswordRehash(storedHash) {
  return !String(storedHash || '').startsWith('$argon2id$');
}

/**
 * Precomputed Argon2id hash used to equalize login response timing for nonexistent accounts.
 */
export async function getDummyPasswordHash() {
  if (!cachedDummyHash) {
    cachedDummyHash = await hashPassword(crypto.randomBytes(24).toString('hex'));
  }
  return cachedDummyHash;
}

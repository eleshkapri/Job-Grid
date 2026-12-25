import net from 'net';
import tls from 'tls';
import { logger } from '../utils/logger.js';

const MAX_MEMORY_ENTRIES = 1000;

/**
 * Redis-compatible bounded LRU/TTL in-memory store (active default when REDIS_URL is unset).
 */
class MemoryCacheAdapter {
  constructor() {
    this.mode = 'memory';
    this.store = new Map();
    this.subscribers = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  _purgeExpired(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry;
  }

  async get(key) {
    const entry = this._purgeExpired(key);
    if (!entry) {
      this.misses += 1;
      return null;
    }
    // Refresh LRU position
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  async set(key, value, ttlSec = 300) {
    if (this.store.size >= MAX_MEMORY_ENTRIES && !this.store.has(key)) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    const expiresAt = ttlSec > 0 ? Date.now() + ttlSec * 1000 : 0;
    this.store.set(key, { value: String(value), expiresAt });
    return 'OK';
  }

  async del(key) {
    return this.store.delete(key) ? 1 : 0;
  }

  async incr(key, ttlSec = 60) {
    const entry = this._purgeExpired(key);
    const next = entry ? (Number.parseInt(entry.value, 10) || 0) + 1 : 1;
    const expiresAt = entry?.expiresAt || (ttlSec > 0 ? Date.now() + ttlSec * 1000 : 0);
    this.store.set(key, { value: String(next), expiresAt });
    return next;
  }

  async publish(channel, message) {
    const listeners = this.subscribers.get(channel);
    if (!listeners) return 0;
    for (const fn of listeners) {
      try {
        fn(message);
      } catch {
        // isolate subscriber errors
      }
    }
    return listeners.size;
  }

  subscribe(channel, listener) {
    if (!this.subscribers.has(channel)) {
      this.subscribers.set(channel, new Set());
    }
    this.subscribers.get(channel).add(listener);
    return () => this.subscribers.get(channel)?.delete(listener);
  }

  getStats() {
    const now = Date.now();
    for (const [k, v] of this.store.entries()) {
      if (v.expiresAt && now > v.expiresAt) this.store.delete(k);
    }
    return {
      backend: 'memory-redis-compatible',
      connected: true,
      keys: this.store.size,
      hits: this.hits,
      misses: this.misses,
      redisConfigured: false,
    };
  }
}

function encodeRespCommand(args) {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const str = String(arg);
    out += `$${Buffer.byteLength(str, 'utf8')}\r\n${str}\r\n`;
  }
  return out;
}

/**
 * Minimal zero-dependency RESP2 client used automatically when REDIS_URL is configured.
 * Falls back safely to MemoryCacheAdapter if Redis is unreachable.
 */
class RespRedisAdapter {
  constructor(redisUrl, fallback) {
    this.url = new URL(redisUrl);
    this.fallback = fallback;
    this.mode = 'redis';
    this.host = this.url.hostname || '127.0.0.1';
    this.port = Number(this.url.port) || (this.url.protocol === 'rediss:' ? 6380 : 6379);
    this.useTls = this.url.protocol === 'rediss:';
    this.password = this.url.password ? decodeURIComponent(this.url.password) : '';
    this.username = this.url.username ? decodeURIComponent(this.url.username) : '';
    this.connected = false;
    this.hits = 0;
    this.misses = 0;
  }

  async _send(commandArgs, timeoutMs = 1500) {
    return new Promise((resolve, reject) => {
      const socket = this.useTls
        ? tls.connect({ host: this.host, port: this.port, servername: this.host })
        : net.createConnection({ host: this.host, port: this.port });

      let buffer = '';
      let authed = !this.password;
      let settled = false;

      const finish = (err, val) => {
        if (settled) return;
        settled = true;
        socket.destroy();
        if (err) {
          this.connected = false;
          reject(err);
        } else {
          this.connected = true;
          resolve(val);
        }
      };

      socket.setTimeout(timeoutMs, () => finish(new Error('Redis timeout')));
      socket.on('error', (err) => finish(err));

      socket.on('connect', () => {
        if (!authed) {
          const authArgs = this.username ? ['AUTH', this.username, this.password] : ['AUTH', this.password];
          socket.write(encodeRespCommand(authArgs));
        } else {
          socket.write(encodeRespCommand(commandArgs));
        }
      });

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        if (!buffer.includes('\r\n')) return;

        if (!authed) {
          if (buffer.startsWith('+OK\r\n')) {
            authed = true;
            buffer = buffer.slice(5);
            socket.write(encodeRespCommand(commandArgs));
            return;
          }
          if (buffer.startsWith('-')) {
            finish(new Error('Redis AUTH failed'));
          }
          return;
        }

        const type = buffer[0];
        const eol = buffer.indexOf('\r\n');
        if (eol === -1) return;
        const line = buffer.slice(1, eol);

        if (type === '+') return finish(null, line);
        if (type === ':') return finish(null, Number.parseInt(line, 10));
        if (type === '-') return finish(new Error(line));
        if (type === '$') {
          const len = Number.parseInt(line, 10);
          if (len === -1) return finish(null, null);
          const start = eol + 2;
          if (buffer.length < start + len + 2) return;
          return finish(null, buffer.slice(start, start + len));
        }
      });
    });
  }

  async get(key) {
    try {
      const val = await this._send(['GET', key]);
      if (val === null) this.misses += 1;
      else this.hits += 1;
      return val;
    } catch {
      return this.fallback.get(key);
    }
  }

  async set(key, value, ttlSec = 300) {
    try {
      if (ttlSec > 0) {
        return await this._send(['SET', key, String(value), 'EX', String(Math.floor(ttlSec))]);
      }
      return await this._send(['SET', key, String(value)]);
    } catch {
      return this.fallback.set(key, value, ttlSec);
    }
  }

  async del(key) {
    try {
      return await this._send(['DEL', key]);
    } catch {
      return this.fallback.del(key);
    }
  }

  async incr(key, ttlSec = 60) {
    try {
      const val = await this._send(['INCR', key]);
      if (val === 1 && ttlSec > 0) {
        await this._send(['EXPIRE', key, String(Math.floor(ttlSec))]).catch(() => {});
      }
      return val;
    } catch {
      return this.fallback.incr(key, ttlSec);
    }
  }

  async publish(channel, message) {
    try {
      return await this._send(['PUBLISH', channel, String(message)]);
    } catch {
      return this.fallback.publish(channel, message);
    }
  }

  subscribe(channel, listener) {
    return this.fallback.subscribe(channel, listener);
  }

  getStats() {
    return {
      backend: this.connected ? 'redis' : 'redis-fallback-memory',
      connected: this.connected,
      host: `${this.host}:${this.port}`,
      hits: this.hits,
      misses: this.misses,
      redisConfigured: true,
    };
  }
}

let singletonCache = null;

export function getCacheService() {
  if (singletonCache) return singletonCache;
  const fallback = new MemoryCacheAdapter();
  const redisUrl = String(process.env.REDIS_URL || '').trim();
  if (redisUrl && /^rediss?:\/\//i.test(redisUrl)) {
    try {
      singletonCache = new RespRedisAdapter(redisUrl, fallback);
      logger.info('cache_adapter_initialized', { backend: 'redis' });
      return singletonCache;
    } catch {
      logger.warn('cache_redis_url_invalid', { fallback: 'memory' });
    }
  }
  singletonCache = fallback;
  return singletonCache;
}

export async function getCachedJson(key) {
  const raw = await getCacheService().get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function setCachedJson(key, value, ttlSec = 300) {
  return getCacheService().set(key, JSON.stringify(value), ttlSec);
}

export function resetCacheForTests() {
  singletonCache = new MemoryCacheAdapter();
  return singletonCache;
}

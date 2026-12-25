import crypto from 'crypto';
import { isAllowedClientOrigin } from '../config/env.js';
import { AUTH_COOKIE_NAME, parseCookies } from '../utils/cookies.js';
import { verifyAuthToken } from '../utils/jwt.js';
import { hashTokenDigest } from '../utils/security.js';
import { TokenBlacklistModel } from '../models/tokenBlacklist.model.js';
import { UserModel } from '../models/user.model.js';
import { logger } from '../utils/logger.js';

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_BYTES = 64 * 1024;
const HEARTBEAT_MS = 30000;

// Map<userId, Set<{ socket, isAlive }>>
const userClients = new Map();
let heartbeatTimer = null;

function encodeWsFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuffer]);
}

function sendJsonFrame(socket, payload) {
  if (!socket || socket.destroyed || !socket.writable) return false;
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  socket.write(encodeWsFrame(0x1, buf));
  return true;
}

function decodeWsFrames(buffer) {
  const frames = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const opcode = b0 & 0x0f;
    const masked = (b1 & 0x80) !== 0;
    let payloadLen = b1 & 0x7f;
    let pos = offset + 2;

    if (payloadLen === 126) {
      if (pos + 2 > buffer.length) break;
      payloadLen = buffer.readUInt16BE(pos);
      pos += 2;
    } else if (payloadLen === 127) {
      if (pos + 8 > buffer.length) break;
      payloadLen = Number(buffer.readBigUInt64BE(pos));
      pos += 8;
    }

    if (payloadLen > MAX_FRAME_BYTES) {
      return { frames: [], remaining: Buffer.alloc(0), error: 'Frame too large' };
    }

    const maskLen = masked ? 4 : 0;
    if (pos + maskLen + payloadLen > buffer.length) break;

    const mask = masked ? buffer.subarray(pos, pos + 4) : null;
    pos += maskLen;
    const payload = Buffer.from(buffer.subarray(pos, pos + payloadLen));
    if (mask) {
      for (let i = 0; i < payload.length; i += 1) {
        payload[i] ^= mask[i % 4];
      }
    }

    frames.push({ opcode, payload });
    offset = pos + payloadLen;
  }

  return { frames, remaining: buffer.subarray(offset), error: null };
}

function extractWsToken(req) {
  const auth = String(req.headers.authorization || '');
  if (auth.startsWith('Bearer ')) {
    const t = auth.slice(7).trim();
    if (t) return t;
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[AUTH_COOKIE_NAME]) return cookies[AUTH_COOKIE_NAME];

  // Optional Sec-WebSocket-Protocol: bearer, <token>
  const proto = String(req.headers['sec-websocket-protocol'] || '');
  const parts = proto.split(',').map((s) => s.trim());
  if (parts[0] === 'bearer' && parts[1]) return parts[1];
  return null;
}

function rejectUpgrade(socket, statusCode, message) {
  socket.write(
    `HTTP/1.1 ${statusCode} ${message}\r\n` +
      'Content-Type: text/plain\r\n' +
      'Connection: close\r\n\r\n' +
      message
  );
  socket.destroy();
}

function registerClient(userId, client) {
  if (!userClients.has(userId)) userClients.set(userId, new Set());
  userClients.get(userId).add(client);
}

function unregisterClient(userId, client) {
  const set = userClients.get(userId);
  if (!set) return;
  set.delete(client);
  if (set.size === 0) userClients.delete(userId);
}

/**
 * Emits a real-time JSON event strictly to sockets authenticated as `userId`.
 */
export function emitToUser(userId, event, data = {}) {
  const set = userClients.get(Number(userId));
  if (!set || set.size === 0) return 0;
  const envelope = { event, data, ts: new Date().toISOString() };
  let sent = 0;
  for (const client of set) {
    if (sendJsonFrame(client.socket, envelope)) sent += 1;
  }
  return sent;
}

export function getWebSocketStats() {
  let connections = 0;
  for (const set of userClients.values()) connections += set.size;
  return {
    path: '/ws',
    protocol: 'RFC-6455 (zero-dep)',
    activeUsers: userClients.size,
    activeConnections: connections,
  };
}

/**
 * Attaches an authenticated, Origin-verified, zero-dependency RFC-6455 WebSocket server on `/ws`.
 */
export function attachWebSocketServer(httpServer) {
  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = String(req.url || '/');
    const pathOnly = reqUrl.split('?')[0];
    if (pathOnly !== '/ws') {
      return rejectUpgrade(socket, 404, 'Not Found');
    }

    const origin = req.headers.origin;
    if (origin && !isAllowedClientOrigin(origin)) {
      return rejectUpgrade(socket, 403, 'Forbidden Origin');
    }

    const wsKey = String(req.headers['sec-websocket-key'] || '').trim();
    if (!wsKey) {
      return rejectUpgrade(socket, 400, 'Missing WebSocket Key');
    }

    const token = extractWsToken(req);
    if (!token) {
      return rejectUpgrade(socket, 401, 'Unauthorized');
    }

    let decoded;
    try {
      decoded = verifyAuthToken(token);
    } catch {
      return rejectUpgrade(socket, 401, 'Invalid Token');
    }

    const userId = Number(decoded?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return rejectUpgrade(socket, 401, 'Invalid Claims');
    }

    if (TokenBlacklistModel.isRevoked(hashTokenDigest(token))) {
      return rejectUpgrade(socket, 401, 'Revoked Token');
    }

    const user = UserModel.findPublicById(userId);
    if (!user || user.is_active === 0) {
      return rejectUpgrade(socket, 403, 'Account Unavailable');
    }

    const accept = crypto.createHash('sha1').update(`${wsKey}${WS_GUID}`).digest('base64');
    const protoHeader = String(req.headers['sec-websocket-protocol'] || '').startsWith('bearer')
      ? 'Sec-WebSocket-Protocol: bearer\r\n'
      : '';

    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${accept}\r\n` +
        protoHeader +
        '\r\n'
    );

    const client = { socket, userId, isAlive: true, buffer: head?.length ? Buffer.from(head) : Buffer.alloc(0) };
    registerClient(userId, client);
    sendJsonFrame(socket, { event: 'connected', data: { userId }, ts: new Date().toISOString() });
    logger.info('ws_connected', { userId });

    const processChunk = (chunk) => {
      client.buffer = Buffer.concat([client.buffer, chunk]);
      const { frames, remaining, error } = decodeWsFrames(client.buffer);
      if (error) {
        socket.end(encodeWsFrame(0x8, Buffer.alloc(0)));
        return socket.destroy();
      }
      client.buffer = remaining;

      for (const frame of frames) {
        if (frame.opcode === 0x8) {
          socket.end(encodeWsFrame(0x8, Buffer.alloc(0)));
          return socket.destroy();
        }
        if (frame.opcode === 0x9) {
          socket.write(encodeWsFrame(0xa, frame.payload));
        } else if (frame.opcode === 0xa) {
          client.isAlive = true;
        } else if (frame.opcode === 0x1) {
          const text = frame.payload.toString('utf8').slice(0, 512);
          try {
            const msg = JSON.parse(text);
            if (msg?.type === 'ping') {
              sendJsonFrame(socket, { event: 'pong', ts: new Date().toISOString() });
            }
          } catch {
            // ignore non-JSON messages safely
          }
        }
      }
    };

    if (client.buffer.length > 0) {
      const initial = client.buffer;
      client.buffer = Buffer.alloc(0);
      processChunk(initial);
    }

    socket.on('data', processChunk);
    socket.on('close', () => unregisterClient(userId, client));
    socket.on('error', () => unregisterClient(userId, client));
    return undefined;
  });

  if (!heartbeatTimer) {
    heartbeatTimer = setInterval(() => {
      for (const set of userClients.values()) {
        for (const client of set) {
          if (!client.isAlive) {
            client.socket.destroy();
            continue;
          }
          client.isAlive = false;
          if (!client.socket.destroyed && client.socket.writable) {
            client.socket.write(encodeWsFrame(0x9, Buffer.alloc(0)));
          }
        }
      }
    }, HEARTBEAT_MS);
    if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();
  }
}

export function closeAllWebSockets() {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  for (const set of userClients.values()) {
    for (const client of set) {
      client.socket.destroy();
    }
  }
  userClients.clear();
}

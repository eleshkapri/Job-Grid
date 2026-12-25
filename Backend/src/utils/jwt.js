import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';

export const JWT_ISSUER = 'job-grid-api';
export const JWT_AUDIENCE = 'job-grid-client';

export function signAuthToken(user, { expiresIn = '7d' } = {}) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role || 'user',
      jti: crypto.randomUUID(),
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn,
    }
  );
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

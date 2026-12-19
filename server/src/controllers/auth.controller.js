import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../utils/cookies.js';
import { hashTokenDigest } from '../utils/security.js';
import { extractAllTokens } from '../middlewares/auth.middleware.js';
import { UserModel } from '../models/user.model.js';
import { TokenBlacklistModel } from '../models/tokenBlacklist.model.js';
import { SecurityEventModel } from '../models/securityEvent.model.js';
import { validateLogin, validateSignup } from '../validators/auth.validator.js';

// Precomputed valid bcrypt hash (cost 12) used to equalize login response timing
const DUMMY_HASH = '$2b$12$4TmrvAeZ6MhL0cu/rz8hQ.zR0bifL0luX7DBw6HYJt.uAQ6Htp5SC';

function issueToken(user) {
  return jwt.sign(
    {
      id: user.id,
      role: user.role || 'user',
      jti: crypto.randomUUID(),
    },
    getJwtSecret(),
    { algorithm: 'HS256', expiresIn: '7d' }
  );
}

export async function signupController(req, res) {
  try {
    const parsed = validateSignup(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { name, email, password } = parsed.data;
    if (UserModel.existsByEmail(email)) {
      return res.status(409).json({ error: 'Unable to create account with these details. Try signing in instead.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = UserModel.create({ name, email, passwordHash, role: 'user' });
    const token = issueToken(user);

    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    return res.status(201).json({ token, user });
  } catch (err) {
    if (String(err?.code || '').includes('SQLITE_CONSTRAINT')) {
      return res.status(409).json({ error: 'Unable to create account with these details. Try signing in instead.' });
    }
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export async function loginController(req, res) {
  try {
    const parsed = validateLogin(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { email, password } = parsed.data;
    const user = UserModel.findByEmailWithPassword(email);

    if (!user) {
      await bcrypt.compare(password, DUMMY_HASH);
      SecurityEventModel.record({
        category: 'Failed authentication attempts',
        method: req.method,
        path: req.path,
        statusCode: 401,
        ip: req.ip,
        reason: 'Invalid credentials',
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      SecurityEventModel.record({
        category: 'Failed authentication attempts',
        method: req.method,
        path: req.path,
        statusCode: 401,
        ip: req.ip,
        reason: 'Invalid credentials',
      });
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.is_active === 0) {
      return res.status(403).json({ error: 'This account has been deactivated.' });
    }

    const token = issueToken(user);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role || 'user',
        created_at: user.created_at,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function logoutController(req, res) {
  try {
    const tokens = extractAllTokens(req);
    const secret = getJwtSecret();

    for (const token of tokens) {
      let decoded = null;
      try {
        decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
      } catch {
        decoded = null;
      }
      if (decoded) {
        const expSec =
          typeof decoded.exp === 'number'
            ? decoded.exp
            : Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
        TokenBlacklistModel.revoke(hashTokenDigest(token), expSec);
      }
    }

    const opts = getAuthCookieOptions();
    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: opts.httpOnly,
      secure: opts.secure,
      sameSite: opts.sameSite,
      path: opts.path,
    });

    return res.status(200).json({ success: true, message: 'Signed out successfully.' });
  } catch {
    return res.status(500).json({ error: 'Unable to sign out right now.' });
  }
}

export function getMeController(req, res) {
  return res.status(200).json({ user: req.user });
}

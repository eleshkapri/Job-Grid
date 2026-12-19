import crypto from 'crypto';
import { performance } from 'perf_hooks';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../config/env.js';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../utils/cookies.js';
import { sanitizeText } from '../utils/security.js';
import { UserModel } from '../models/user.model.js';
import { ApplicationModel } from '../models/application.model.js';
import { AtsReportModel } from '../models/atsReport.model.js';
import { SecurityEventModel } from '../models/securityEvent.model.js';
import { getCachedJobsStats } from '../services/jobs.service.js';
import { validateLogin } from '../validators/auth.validator.js';

const DUMMY_HASH = '$2b$12$4TmrvAeZ6MhL0cu/rz8hQ.zR0bifL0luX7DBw6HYJt.uAQ6Htp5SC';

export const SECURITY_CONTROLS = [
  {
    id: '01',
    title: 'Server-side schema validation',
    layer: 'Validators',
    detail: 'Every POST, PUT, and PATCH payload is strictly checked server-side for types, lengths, URL schemes, email syntax, and status allowlists.',
  },
  {
    id: '02',
    title: 'Magic-byte resume verification',
    layer: 'Upload Vault',
    detail: 'Resumes are buffered in memory, verified against real PDF, OLE2 DOC, or OOXML DOCX magic bytes, stored privately with UUID names, and never exposed via static URLs.',
  },
  {
    id: '03',
    title: 'Timing-safe auth & bcrypt (cost 12)',
    layer: 'Identity',
    detail: 'Passwords are hashed with bcrypt cost 12. Missing accounts compare against a dummy hash and always return a uniform 401 message to prevent email enumeration.',
  },
  {
    id: '04',
    title: 'SHA-256 JWT revocation blacklist',
    layer: 'Sessions',
    detail: 'Logout immediately records the SHA-256 token digest in SQLite until expiration, invalidating signed-out cookies and Bearer tokens immediately.',
  },
  {
    id: '05',
    title: 'HttpOnly cookie + CSRF guard',
    layer: 'Browser Defense',
    detail: 'The web client authenticates with HttpOnly, SameSite cookies instead of localStorage JWTs, protected by Origin, Referer, Sec-Fetch-Site, and custom header checks.',
  },
  {
    id: '06',
    title: 'Automated probe & traversal shield',
    layer: 'Edge Telemetry',
    detail: 'Requests probing .env, .git, wp-admin, shell scripts, credentials, or encoded ../ paths are blocked cleanly and recorded with anonymized IP hashes.',
  },
  {
    id: '07',
    title: '100% parameterized SQLite queries',
    layer: 'Database',
    detail: 'All queries use prepared statements with ? placeholders under WAL mode and foreign_keys=ON — eliminating SQL injection structurally.',
  },
  {
    id: '08',
    title: 'Strict CORS, CSP & rate limiting',
    layer: 'Network',
    detail: 'Helmet enforces strict API CSP, DENY frame options, nosniff, and HSTS (prod). Bounded rate limiters throttle API, auth, upload, and AI routes.',
  },
  {
    id: '09',
    title: 'Formula-safe CSV & ownership checks',
    layer: 'Authorization',
    detail: 'Application reads, updates, deletes, ATS reports, and CSV exports enforce server-side ownership checks and neutralize formula injection prefixes.',
  },
];

function issueAdminToken(user) {
  return jwt.sign(
    { id: user.id, role: 'admin', jti: crypto.randomUUID() },
    getJwtSecret(),
    { algorithm: 'HS256', expiresIn: '24h' }
  );
}

export async function adminLoginController(req, res) {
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
        category: 'Failed admin logins',
        method: req.method,
        path: req.path,
        statusCode: 401,
        ip: req.ip,
        reason: 'Invalid admin credentials',
      });
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword || user.role !== 'admin') {
      SecurityEventModel.record({
        category: 'Failed admin logins',
        method: req.method,
        path: req.path,
        statusCode: 401,
        ip: req.ip,
        reason: 'Rejected admin login attempt',
      });
      return res.status(401).json({ error: 'Invalid administrator credentials.' });
    }

    if (user.is_active === 0) {
      return res.status(403).json({ error: 'Administrator account is deactivated.' });
    }

    const token = issueAdminToken(user);
    const cookieOpts = getAuthCookieOptions();
    res.cookie(AUTH_COOKIE_NAME, token, { ...cookieOpts, maxAge: 24 * 60 * 60 * 1000 });

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: 'admin',
        created_at: user.created_at,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

export function getAdminOverviewController(_req, res) {
  try {
    const start = performance.now();
    const totalUsers = UserModel.countAll();
    const activeUsers = UserModel.countActive();
    const totalApplications = ApplicationModel.countAll();
    const totalReports = AtsReportModel.countAll();
    const dbLatencyMs = Number((performance.now() - start).toFixed(2));
    const jobsMeta = getCachedJobsStats();
    const securitySnapshot = SecurityEventModel.getAggregateSnapshot();

    return res.status(200).json({
      stats: {
        totalUsers,
        activeUsers,
        suspendedUsers: Math.max(0, totalUsers - activeUsers),
        totalApplications,
        totalReports,
        liveIndexedJobs: jobsMeta.cachedCount,
        jobsSourceMode: jobsMeta.mode,
        dbLatencyMs,
        uptimeSec: Math.round(process.uptime()),
      },
      security: {
        status: 'hardened',
        generatedAt: new Date().toISOString(),
        snapshot: securitySnapshot,
        controls: SECURITY_CONTROLS,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load admin overview.' });
  }
}

export function listAdminUsersController(req, res) {
  try {
    const search = sanitizeText(req.query.search || '', 120);
    const users = UserModel.listWithCounts({ search });
    return res.status(200).json({ users });
  } catch {
    return res.status(500).json({ error: 'Unable to load users.' });
  }
}

export function updateAdminUserStatusController(req, res) {
  try {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'Invalid user identifier.' });
    }
    if (targetId === Number(req.user.id)) {
      return res.status(400).json({ error: 'You cannot deactivate your own administrator account.' });
    }

    const existing = UserModel.findPublicById(targetId);
    if (!existing) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const isActive = req.body?.is_active;
    if (typeof isActive !== 'boolean') {
      return res.status(400).json({ error: 'is_active must be a boolean.' });
    }

    const updated = UserModel.setActiveStatus(targetId, isActive);
    return res.status(200).json({ user: updated });
  } catch {
    return res.status(500).json({ error: 'Unable to update user status.' });
  }
}

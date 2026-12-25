import { performance } from 'perf_hooks';
import { AUTH_COOKIE_NAME, getAuthCookieOptions } from '../utils/cookies.js';
import { signAuthToken } from '../utils/jwt.js';
import {
  getDummyPasswordHash,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from '../utils/password.js';
import { sanitizeText } from '../utils/security.js';
import { UserModel } from '../models/user.model.js';
import { ApplicationModel } from '../models/application.model.js';
import { AtsReportModel } from '../models/atsReport.model.js';
import { SecurityEventModel } from '../models/securityEvent.model.js';
import { getCachedJobsStats, getCircuitBreakerSnapshot } from '../services/jobs.service.js';
import { getCacheService } from '../services/cache.service.js';
import { getDatabaseArchitectureInfo } from '../config/dbDialect.js';
import { getWebSocketStats } from '../services/ws.service.js';
import { runAtsEvaluationHarness } from '../services/finetune.service.js';
import { verifySystemPromptsClean } from '../utils/promptGuard.js';
import { getMetricsSnapshot } from '../services/metrics.service.js';
import { listDatabaseBackups, runDatabaseBackup } from '../services/backup.service.js';
import { validateLogin } from '../validators/auth.validator.js';

export const SECURITY_CONTROLS = [
  {
    id: '01',
    title: 'Server-side schema validation',
    layer: 'Validators',
    detail: 'Every POST, PUT, and PATCH payload is strictly checked server-side for types, lengths, URL schemes, email syntax, and status allowlists.',
  },
  {
    id: '02',
    title: 'Magic-byte & double-ext upload vault',
    layer: 'Upload Vault',
    detail: 'Resumes are buffered in memory, reject double extensions (e.g. .php.pdf), verify PDF/DOC/DOCX magic bytes, and save under UUID names outside static routes.',
  },
  {
    id: '03',
    title: 'Argon2id hashing & timing-safe auth',
    layer: 'Identity',
    detail: 'Passwords use Node.js 24 native OpenSSL Argon2id (19 MiB, t=2, p=1) with transparent legacy bcrypt auto-upgrade and uniform 401 responses.',
  },
  {
    id: '04',
    title: 'SHA-256 JWT revocation & strict claims',
    layer: 'Sessions',
    detail: 'HS256 tokens pin issuer/audience/jti claims. Logout records the SHA-256 token digest in SQLite until expiry, revoking cookies and Bearer tokens immediately.',
  },
  {
    id: '05',
    title: 'HttpOnly cookie + CSRF guard',
    layer: 'Browser Defense',
    detail: 'The web client authenticates with HttpOnly, SameSite cookies instead of localStorage JWTs, protected by Origin, Referer, Sec-Fetch-Site, and custom header checks.',
  },
  {
    id: '06',
    title: 'Probe, SQLi, XSS & AI prompt-guard shield',
    layer: 'Edge Telemetry',
    detail: 'Blocks .env/.git/traversal/encoded SQLi & XSS probes plus dual-stage AI prompt-injection/system-prompt leak attacks (autocomplete, footnote, Hinglish) with anonymized IP hashes.',
  },
  {
    id: '07',
    title: '100% parameterized SQLite & backups',
    layer: 'Database',
    detail: 'All queries use prepared statements with ? bindings under WAL mode and foreign_keys=ON, paired with online atomic db.backup() snapshots and retention pruning.',
  },
  {
    id: '08',
    title: 'Strict CORS, CSP, SSRF & rate limits',
    layer: 'Network',
    detail: 'Helmet CSP, DENY frame options, nosniff, dynamic HSTS, ATS host SSRF allowlist, circuit breakers, Brotli compression, and per-route rate limiters.',
  },
  {
    id: '09',
    title: 'Idempotency, CSV safety & ownership',
    layer: 'Authorization',
    detail: 'Server-side ownership checks enforce 403 isolation, Idempotency-Key blocks duplicate writes, and RFC-4180 CSV exports neutralize formula prefixes.',
  },
];

export async function adminLoginController(req, res) {
  try {
    const parsed = validateLogin(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const { email, password } = parsed.data;
    const user = UserModel.findByEmailWithPassword(email);

    if (!user) {
      await verifyPassword(password, await getDummyPasswordHash());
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

    const validPassword = await verifyPassword(password, user.password_hash);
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

    if (needsPasswordRehash(user.password_hash)) {
      const upgradedHash = await hashPassword(password);
      UserModel.updatePasswordHash(user.id, upgradedHash);
    }

    const token = signAuthToken({ id: user.id, role: 'admin' }, { expiresIn: '24h' });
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
    const metrics = getMetricsSnapshot();
    const circuitBreakers = getCircuitBreakerSnapshot();
    const backups = listDatabaseBackups();
    const evalBench = runAtsEvaluationHarness();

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
        passwordHashing: 'Argon2id (Node 24 native + legacy bcrypt auto-upgrade)',
        backupCount: backups.length,
        latestBackupAt: backups[0]?.createdAt || null,
        serviceMode: String(process.env.SERVICE_MODE || 'all'),
      },
      architecture: {
        cache: getCacheService().getStats(),
        database: getDatabaseArchitectureInfo(),
        websocket: getWebSocketStats(),
        mcp: {
          transport: 'stdio (JSON-RPC 2.0)',
          entry: 'Backend/mcp/server.js',
          tools: 4,
        },
        finetune: {
          f1: evalBench.f1,
          precision: evalBench.precision,
          recall: evalBench.recall,
          script: evalBench.trainingScript,
        },
        promptGuard: {
          mode: 'dual-stage input + output guard (zero external LLM required)',
          systemPromptsClean: verifySystemPromptsClean().clean,
        },
      },
      metrics,
      circuitBreakers,
      backups: backups.slice(0, 5),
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
    const limit = Math.min(Math.max(1, Number.parseInt(req.query.limit, 10) || 100), 100);
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const offset = (page - 1) * limit;
    const users = UserModel.listWithCounts({ search, limit, offset });
    res.setHeader('X-Page', String(page));
    res.setHeader('X-Limit', String(limit));
    return res.status(200).json({ users });
  } catch {
    return res.status(500).json({ error: 'Unable to load users.' });
  }
}

export function listAdminBackupsController(_req, res) {
  try {
    return res.status(200).json({ backups: listDatabaseBackups() });
  } catch {
    return res.status(500).json({ error: 'Unable to list backups.' });
  }
}

export async function createAdminBackupController(_req, res) {
  try {
    const result = await runDatabaseBackup({ tag: 'admin' });
    if (result.skipped) {
      return res.status(200).json({ ...result, backups: listDatabaseBackups() });
    }
    return res.status(201).json({ backup: result, backups: listDatabaseBackups() });
  } catch {
    return res.status(500).json({ error: 'Unable to create database backup.' });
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

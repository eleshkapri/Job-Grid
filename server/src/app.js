import express from 'express';
import cors from 'cors';
import { isAllowedClientOrigin, isProduction } from './config/env.js';
import { parseCookies } from './utils/cookies.js';
import { securityHeaders } from './middlewares/securityHeaders.middleware.js';
import { probeGuard } from './middlewares/probeGuard.middleware.js';
import { enforceCookieCsrfGuard } from './middlewares/csrf.middleware.js';
import { sanitizeRequestPayload } from './middlewares/sanitize.middleware.js';
import { globalApiLimiter } from './middlewares/rateLimit.middleware.js';
import { UserModel } from './models/user.model.js';
import { ApplicationModel } from './models/application.model.js';
import { SecurityEventModel } from './models/securityEvent.model.js';
import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import jobsRoutes from './routes/jobs.routes.js';
import applicationRoutes from './routes/application.routes.js';
import aiRoutes from './routes/ai.routes.js';
import securityRoutes from './routes/security.routes.js';
import adminRoutes from './routes/admin.routes.js';

export function createApp({ enableRateLimits = true } = {}) {
  const app = express();
  app.disable('x-powered-by');

  if (isProduction() || process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1);
  }

  app.use(securityHeaders);
  app.use(probeGuard);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedClientOrigin(origin)) {
          return callback(null, true);
        }
        const err = new Error('Blocked by CORS policy');
        err.status = 403;
        err.isCors = true;
        return callback(err);
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    })
  );

  // Strict 100 KB body cap prevents memory abuse on JSON/form routes
  app.use(express.json({ limit: '100kb' }));
  app.use(express.urlencoded({ extended: true, limit: '100kb' }));

  app.use((req, _res, next) => {
    req.cookies = parseCookies(req.headers.cookie);
    next();
  });

  app.use(enforceCookieCsrfGuard);
  app.use(sanitizeRequestPayload);

  if (enableRateLimits) {
    app.use('/api', globalApiLimiter);
  }

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', time: new Date().toISOString() });
  });

  app.get('/api/stats', (_req, res) => {
    try {
      const totalUsers = UserModel.countAll();
      const totalApplications = ApplicationModel.countAll();
      res.status(200).json({ totalUsers, totalApplications, platforms: 6 });
    } catch {
      res.status(200).json({ totalUsers: 0, totalApplications: 0, platforms: 6 });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/jobs', jobsRoutes);
  app.use('/api/applications', applicationRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/security', securityRoutes);
  app.use('/api/admin', adminRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  app.use((err, req, res, _next) => {
    if (err?.isCors) {
      SecurityEventModel.record({
        category: 'CORS rejections',
        method: req.method,
        path: req.path,
        statusCode: 403,
        ip: req.ip,
        reason: 'Origin not in allowlist',
      });
      return res.status(403).json({ error: 'Cross-origin request denied.' });
    }
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Malformed JSON request payload.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request payload exceeds 100 KB limit.' });
    }
    console.error('Unhandled server error:', err?.message || 'unknown');
    return res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

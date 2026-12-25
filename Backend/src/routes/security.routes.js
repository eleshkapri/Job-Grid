import { Router } from 'express';
import { getSecurityOverviewController } from '../controllers/security.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/admin.middleware.js';

const router = Router();

// Private operator telemetry — never publicly readable
router.get('/overview', authenticateToken, requireAdmin, getSecurityOverviewController);

export default router;

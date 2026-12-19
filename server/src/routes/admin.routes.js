import { Router } from 'express';
import {
  adminLoginController,
  getAdminOverviewController,
  listAdminUsersController,
  updateAdminUserStatusController,
} from '../controllers/admin.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/admin.middleware.js';
import { authRateLimiter } from '../middlewares/rateLimit.middleware.js';

const router = Router();

router.post('/login', authRateLimiter, adminLoginController);
router.get('/overview', authenticateToken, requireAdmin, getAdminOverviewController);
router.get('/users', authenticateToken, requireAdmin, listAdminUsersController);
router.patch('/users/:id/status', authenticateToken, requireAdmin, updateAdminUserStatusController);

export default router;

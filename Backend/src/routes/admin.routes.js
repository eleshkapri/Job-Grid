import { Router } from 'express';
import {
  adminLoginController,
  createAdminBackupController,
  getAdminOverviewController,
  listAdminBackupsController,
  listAdminUsersController,
  updateAdminUserStatusController,
} from '../controllers/admin.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { requireAdmin } from '../middlewares/admin.middleware.js';
import { authRateLimiter, writeRateLimiter } from '../middlewares/rateLimit.middleware.js';

const router = Router();

router.post('/login', authRateLimiter, adminLoginController);
router.get('/overview', authenticateToken, requireAdmin, getAdminOverviewController);
router.get('/users', authenticateToken, requireAdmin, listAdminUsersController);
router.patch('/users/:id/status', authenticateToken, requireAdmin, writeRateLimiter, updateAdminUserStatusController);
router.get('/backups', authenticateToken, requireAdmin, listAdminBackupsController);
router.post('/backups', authenticateToken, requireAdmin, writeRateLimiter, createAdminBackupController);

export default router;

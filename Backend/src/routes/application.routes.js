import { Router } from 'express';
import {
  createApplicationController,
  deleteApplicationController,
  exportApplicationsCsvController,
  getApplicationSummaryController,
  listApplicationsController,
  updateApplicationController,
} from '../controllers/application.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { verifyApplicationOwnership } from '../middlewares/ownership.middleware.js';
import { enforceIdempotency } from '../middlewares/idempotency.middleware.js';
import { writeRateLimiter } from '../middlewares/rateLimit.middleware.js';

const router = Router();

router.get('/', authenticateToken, listApplicationsController);
router.get('/summary', authenticateToken, getApplicationSummaryController);
router.get('/export', authenticateToken, exportApplicationsCsvController);
router.post('/', authenticateToken, writeRateLimiter, enforceIdempotency, createApplicationController);
router.patch('/:id', authenticateToken, writeRateLimiter, verifyApplicationOwnership, updateApplicationController);
router.delete('/:id', authenticateToken, writeRateLimiter, verifyApplicationOwnership, deleteApplicationController);

export default router;

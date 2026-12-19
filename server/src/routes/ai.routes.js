import { Router } from 'express';
import {
  analyzeMatchController,
  createAtsReportController,
  deleteAtsReportController,
  exportAtsReportController,
  getAiStatusController,
  getAtsReportByIdController,
  listAtsReportsController,
  optimizeProfileController,
} from '../controllers/ai.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { verifyAtsReportOwnership } from '../middlewares/ownership.middleware.js';
import { aiRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { handleResumeUpload } from '../middlewares/upload.middleware.js';

const router = Router();

router.get('/status', getAiStatusController);
router.post('/analyze-match', authenticateToken, aiRateLimiter, analyzeMatchController);
router.post('/optimize-profile', authenticateToken, aiRateLimiter, optimizeProfileController);

// Resume-GenAI-inspired ATS & Interview Prep Reports (strictly owner-scoped)
router.get('/reports', authenticateToken, listAtsReportsController);
router.post('/reports', authenticateToken, aiRateLimiter, handleResumeUpload, createAtsReportController);
router.get('/reports/:id', authenticateToken, verifyAtsReportOwnership, getAtsReportByIdController);
router.get('/reports/:id/export', authenticateToken, verifyAtsReportOwnership, exportAtsReportController);
router.delete('/reports/:id', authenticateToken, verifyAtsReportOwnership, deleteAtsReportController);

export default router;

import { Router } from 'express';
import {
  deleteResumeController,
  downloadResumeController,
  getProfileController,
  updateProfileController,
  uploadResumeController,
} from '../controllers/profile.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { uploadRateLimiter, writeRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { handleResumeUpload } from '../middlewares/upload.middleware.js';

const router = Router();

router.get('/', authenticateToken, getProfileController);
router.put('/', authenticateToken, writeRateLimiter, updateProfileController);
router.post('/resume', authenticateToken, uploadRateLimiter, handleResumeUpload, uploadResumeController);
router.get('/resume/download', authenticateToken, downloadResumeController);
router.delete('/resume', authenticateToken, writeRateLimiter, deleteResumeController);

export default router;

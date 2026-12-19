import { Router } from 'express';
import {
  deleteResumeController,
  downloadResumeController,
  getProfileController,
  updateProfileController,
  uploadResumeController,
} from '../controllers/profile.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { uploadRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { handleResumeUpload } from '../middlewares/upload.middleware.js';

const router = Router();

router.get('/', authenticateToken, getProfileController);
router.put('/', authenticateToken, updateProfileController);
router.post('/resume', authenticateToken, uploadRateLimiter, handleResumeUpload, uploadResumeController);
router.get('/resume/download', authenticateToken, downloadResumeController);
router.delete('/resume', authenticateToken, deleteResumeController);

export default router;

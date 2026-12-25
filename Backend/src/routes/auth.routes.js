import { Router } from 'express';
import {
  getMeController,
  loginController,
  logoutController,
  signupController,
} from '../controllers/auth.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { authRateLimiter } from '../middlewares/rateLimit.middleware.js';

const router = Router();

router.post('/signup', authRateLimiter, signupController);
router.post('/login', authRateLimiter, loginController);
router.post('/logout', logoutController);
router.get('/me', authenticateToken, getMeController);

export default router;

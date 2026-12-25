import { Router } from 'express';
import {
  analyzeMatchController,
  clearRagChunksController,
  createAtsReportController,
  deleteAtsReportController,
  exportAtsReportController,
  exportFinetuneController,
  getAiStatusController,
  getAtsReportByIdController,
  getFinetuneEvalController,
  getRagStatsController,
  indexRagDocumentController,
  listAtsReportsController,
  optimizeProfileController,
  queryRagController,
  runAgentController,
} from '../controllers/ai.controller.js';
import { authenticateToken } from '../middlewares/auth.middleware.js';
import { verifyAtsReportOwnership } from '../middlewares/ownership.middleware.js';
import { aiRateLimiter, writeRateLimiter } from '../middlewares/rateLimit.middleware.js';
import { enforceIdempotency } from '../middlewares/idempotency.middleware.js';
import { enforcePromptGuard } from '../middlewares/promptGuard.middleware.js';
import { handleResumeUpload } from '../middlewares/upload.middleware.js';

const router = Router();

router.get('/status', getAiStatusController);
router.post('/analyze-match', authenticateToken, aiRateLimiter, enforcePromptGuard, analyzeMatchController);
router.post('/optimize-profile', authenticateToken, aiRateLimiter, enforcePromptGuard, optimizeProfileController);

// Resume-GenAI-inspired ATS & Interview Prep Reports (strictly owner-scoped)
router.get('/reports', authenticateToken, listAtsReportsController);
router.post('/reports', authenticateToken, aiRateLimiter, handleResumeUpload, enforcePromptGuard, enforceIdempotency, createAtsReportController);
router.get('/reports/:id', authenticateToken, verifyAtsReportOwnership, getAtsReportByIdController);
router.get('/reports/:id/export', authenticateToken, verifyAtsReportOwnership, exportAtsReportController);
router.delete('/reports/:id', authenticateToken, verifyAtsReportOwnership, deleteAtsReportController);

// Owner-scoped RAG / Vector DB endpoints
router.get('/rag/stats', authenticateToken, getRagStatsController);
router.post('/rag/index', authenticateToken, writeRateLimiter, enforcePromptGuard, indexRagDocumentController);
router.post('/rag/query', authenticateToken, aiRateLimiter, enforcePromptGuard, queryRagController);
router.delete('/rag/chunks', authenticateToken, writeRateLimiter, clearRagChunksController);

// Bounded Multi-Step AI Career Agent (live WebSocket step streaming)
router.post('/agent/run', authenticateToken, aiRateLimiter, enforcePromptGuard, runAgentController);

// SFT Fine-Tuning Data Export (PII-scrubbed JSONL) & Eval Benchmark
router.get('/finetune/eval', authenticateToken, getFinetuneEvalController);
router.post('/finetune/export', authenticateToken, writeRateLimiter, exportFinetuneController);

export default router;

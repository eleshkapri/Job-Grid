import { Router } from 'express';
import { getJobByIdController, listJobsController } from '../controllers/jobs.controller.js';

const router = Router();

router.get('/', listJobsController);
router.get('/:id', getJobByIdController);

export default router;

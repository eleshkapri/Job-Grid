import { FALLBACK_CURATED_JOBS, getAllJobs } from '../services/jobs.service.js';
import { sanitizeText } from '../utils/security.js';

export async function listJobsController(req, res) {
  try {
    const search = sanitizeText(req.query.search || '', 120).toLowerCase();
    const source = sanitizeText(req.query.source || '', 40).toLowerCase();
    const location = sanitizeText(req.query.location || '', 120).toLowerCase();
    const remoteOnly = String(req.query.remoteOnly || '').toLowerCase() === 'true';

    let jobs = await getAllJobs();

    if (source && source !== 'all') {
      jobs = jobs.filter((job) => (job.source || '').toLowerCase() === source);
    }
    if (remoteOnly) {
      jobs = jobs.filter((job) => (job.location || '').toLowerCase().includes('remote') || (job.type || '').toLowerCase() === 'remote');
    } else if (location && location !== 'all') {
      jobs = jobs.filter((job) => (job.location || '').toLowerCase().includes(location));
    }
    if (search) {
      jobs = jobs.filter(
        (job) =>
          (job.title || '').toLowerCase().includes(search) ||
          (job.company || '').toLowerCase().includes(search) ||
          (job.location || '').toLowerCase().includes(search)
      );
    }

    return res.status(200).json(jobs);
  } catch {
    return res.status(200).json(FALLBACK_CURATED_JOBS);
  }
}

export async function getJobByIdController(req, res) {
  try {
    const targetId = sanitizeText(req.params.id || '', 120);
    const jobs = await getAllJobs();
    const found = jobs.find((j) => j.id === targetId);
    if (!found) {
      return res.status(404).json({ error: 'Job not found.' });
    }
    return res.status(200).json(found);
  } catch {
    return res.status(500).json({ error: 'Internal server error.' });
  }
}

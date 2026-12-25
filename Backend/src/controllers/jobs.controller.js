import crypto from 'crypto';
import { FALLBACK_CURATED_JOBS, getAllJobs, getAllJobsWithMeta } from '../services/jobs.service.js';
import { sanitizeText } from '../utils/security.js';

function applyPagination(items, query, res) {
  const total = items.length;
  res.setHeader('X-Total-Count', String(total));

  const hasPaging = query.page !== undefined || query.limit !== undefined;
  if (!hasPaging) {
    res.setHeader('X-Page', '1');
    res.setHeader('X-Limit', String(total));
    res.setHeader('X-Total-Pages', '1');
    res.setHeader('X-Has-More', 'false');
    return items;
  }

  const limit = Math.min(Math.max(1, Number.parseInt(query.limit, 10) || 20), 100);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, Number.parseInt(query.page, 10) || 1), totalPages);
  const start = (page - 1) * limit;
  const sliced = items.slice(start, start + limit);

  res.setHeader('X-Page', String(page));
  res.setHeader('X-Limit', String(limit));
  res.setHeader('X-Total-Pages', String(totalPages));
  res.setHeader('X-Has-More', String(start + limit < total));
  return sliced;
}

export async function listJobsController(req, res) {
  try {
    const search = sanitizeText(req.query.search || '', 120).toLowerCase();
    const source = sanitizeText(req.query.source || '', 40).toLowerCase();
    const location = sanitizeText(req.query.location || '', 120).toLowerCase();
    const remoteOnly = String(req.query.remoteOnly || '').toLowerCase() === 'true';

    const result = await getAllJobsWithMeta();
    let jobs = result.data;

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

    const pageItems = applyPagination(jobs, req.query, res);
    const body = JSON.stringify(pageItems);
    const etag = `W/"${crypto.createHash('sha1').update(body).digest('hex').slice(0, 16)}"`;

    res.setHeader('X-Cache', result.cacheState);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
    res.setHeader('ETag', etag);

    if (req.headers['if-none-match'] === etag) {
      return res.status(304).end();
    }

    return res.status(200).type('application/json').send(body);
  } catch {
    const pageItems = applyPagination(FALLBACK_CURATED_JOBS, req.query, res);
    res.setHeader('X-Cache', 'STALE');
    return res.status(200).json(pageItems);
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

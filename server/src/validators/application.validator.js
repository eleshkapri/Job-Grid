import { sanitizeHttpUrl, sanitizeMultilineText, sanitizeText } from '../utils/security.js';

export const ALLOWED_APPLICATION_STATUSES = new Set([
  'applied',
  'reviewing',
  'interview',
  'offer',
  'rejected',
]);

export function validateStatusFilter(rawStatus) {
  if (!rawStatus || typeof rawStatus !== 'string') return 'all';
  const clean = rawStatus.trim().toLowerCase();
  if (clean === 'all' || ALLOWED_APPLICATION_STATUSES.has(clean)) return clean;
  return null;
}

export function validateCreateApplication(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid application payload.' };
  }

  // Accept canonical job_title (and tolerate legacy extension `title` safely during rollout)
  const rawTitle = body.job_title !== undefined ? body.job_title : body.title;
  const job_title = sanitizeText(rawTitle || '', 160);
  const company = sanitizeText(body.company || '', 120);

  if (!job_title || !company) {
    return { ok: false, error: 'Job title and company are required.' };
  }

  const rawStatus = body.status ? String(body.status).trim().toLowerCase() : 'applied';
  if (!ALLOWED_APPLICATION_STATUSES.has(rawStatus)) {
    return { ok: false, error: 'Invalid application status.' };
  }

  const rawUrl = body.source_url || body.url || '';
  let source_url = '';
  if (String(rawUrl).trim() !== '') {
    source_url = sanitizeHttpUrl(rawUrl);
    if (!source_url) {
      return { ok: false, error: 'Application URL must be a valid http:// or https:// address.' };
    }
  }

  return {
    ok: true,
    data: {
      job_title,
      company,
      source: sanitizeText(body.source || 'Manual', 60) || 'Manual',
      source_url: source_url || null,
      status: rawStatus,
      notes: sanitizeMultilineText(body.notes || '', 2000) || null,
    },
  };
}

export function validateUpdateApplication(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid update payload.' };
  }

  const patch = {};
  if (body.status !== undefined) {
    const cleanStatus = String(body.status).trim().toLowerCase();
    if (!ALLOWED_APPLICATION_STATUSES.has(cleanStatus)) {
      return { ok: false, error: 'Invalid application status.' };
    }
    patch.status = cleanStatus;
  }

  if (body.notes !== undefined) {
    if (body.notes === null) {
      patch.notes = null;
    } else if (typeof body.notes !== 'string') {
      return { ok: false, error: 'Notes must be a string.' };
    } else {
      patch.notes = sanitizeMultilineText(body.notes, 2000) || null;
    }
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'No valid fields provided for update.' };
  }

  return { ok: true, data: patch };
}

import { sanitizeHttpUrl, sanitizeMultilineText, sanitizeText } from '../utils/security.js';

export function validateAnalyzeMatch(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid analysis request.' };
  }
  const job_title = sanitizeText(body.job_title || '', 160);
  const company = sanitizeText(body.company || '', 120);
  const job_description = sanitizeMultilineText(body.job_description || '', 5000);

  if (!job_title) {
    return { ok: false, error: 'Target job title is required.' };
  }

  return {
    ok: true,
    data: { job_title, company, job_description },
  };
}

export function validateCreateAtsReport(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid ATS report payload.' };
  }

  const job_description = sanitizeMultilineText(body.job_description || '', 5000);
  if (job_description.length < 20) {
    return { ok: false, error: 'Please paste a job description (at least 20 characters).' };
  }

  const title = sanitizeText(body.title || body.job_title || '', 160);
  const company = sanitizeText(body.company || '', 120);
  const self_description = sanitizeMultilineText(body.self_description || '', 3000);
  const use_saved_resume = String(body.use_saved_resume ?? 'true').toLowerCase() !== 'false';

  let job_url = '';
  const rawUrl = String(body.job_url || '').trim();
  if (rawUrl) {
    job_url = sanitizeHttpUrl(rawUrl);
    if (!job_url) {
      return { ok: false, error: 'Job posting URL must start with http:// or https://.' };
    }
  }

  return {
    ok: true,
    data: {
      title,
      company,
      job_url,
      job_description,
      self_description,
      use_saved_resume,
    },
  };
}

export function validateOptimizeProfile(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid optimization request.' };
  }
  const targetRole = sanitizeText(body.targetRole || 'Frontend Software Engineer', 120);
  if (targetRole.length < 2) {
    return { ok: false, error: 'Please specify a valid target role.' };
  }
  return { ok: true, data: { targetRole } };
}

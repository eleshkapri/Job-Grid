import { safeJsonParseArray, sanitizeHttpUrl, sanitizeMultilineText, sanitizeText } from '../utils/security.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[+\d()\s-]{5,30}$/;

function validateUrlField(rawValue, label) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { ok: true, value: '' };
  }
  const safe = sanitizeHttpUrl(rawValue);
  if (!safe) {
    return { ok: false, error: `${label} must be a valid http:// or https:// URL.` };
  }
  return { ok: true, value: safe };
}

function normalizeSkills(rawSkills) {
  const arr = safeJsonParseArray(rawSkills);
  const seen = new Set();
  const out = [];
  for (const item of arr) {
    if (typeof item !== 'string') continue;
    const clean = sanitizeText(item, 60);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 60) break;
  }
  return out;
}

function normalizeExperience(rawExp) {
  const arr = safeJsonParseArray(rawExp);
  return arr
    .slice(0, 30)
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      company: sanitizeText(item.company, 120),
      role: sanitizeText(item.role, 120),
      duration: sanitizeText(item.duration, 80),
    }))
    .filter((item) => item.company || item.role || item.duration);
}

function normalizeEducation(rawEdu) {
  const arr = safeJsonParseArray(rawEdu);
  return arr
    .slice(0, 20)
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      school: sanitizeText(item.school, 140),
      degree: sanitizeText(item.degree, 140),
      year: sanitizeText(item.year, 40),
    }))
    .filter((item) => item.school || item.degree || item.year);
}

export function validateProfileUpdate(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid profile payload.' };
  }

  let name;
  if (body.name !== undefined) {
    if (typeof body.name !== 'string') {
      return { ok: false, error: 'Name must be a string.' };
    }
    const cleanName = sanitizeText(body.name, 80).replace(/\s+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    if (cleanName.length < 2) {
      return { ok: false, error: 'Name must be at least 2 characters.' };
    }
    name = cleanName;
  }

  let email;
  if (body.email !== undefined) {
    if (typeof body.email !== 'string') {
      return { ok: false, error: 'Email must be a string.' };
    }
    const cleanEmail = body.email.trim().toLowerCase();
    if (!cleanEmail || cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail)) {
      return { ok: false, error: 'Please provide a valid email address.' };
    }
    email = cleanEmail;
  }

  const phone = sanitizeText(body.phone || '', 30);
  if (phone && !PHONE_RE.test(phone)) {
    return { ok: false, error: 'Please provide a valid phone number.' };
  }

  const linkedinCheck = validateUrlField(body.linkedin_url, 'LinkedIn URL');
  if (!linkedinCheck.ok) return linkedinCheck;

  const portfolioCheck = validateUrlField(body.portfolio_url, 'Portfolio URL');
  if (!portfolioCheck.ok) return portfolioCheck;

  return {
    ok: true,
    data: {
      name,
      email,
      phone,
      location: sanitizeText(body.location || '', 120),
      preferred_location: sanitizeText(body.preferred_location || '', 120),
      remote_only: Boolean(body.remote_only),
      headline: sanitizeText(body.headline || '', 160),
      summary: sanitizeMultilineText(body.summary || '', 2000),
      skills: normalizeSkills(body.skills),
      experience: normalizeExperience(body.experience),
      education: normalizeEducation(body.education),
      linkedin_url: linkedinCheck.value,
      portfolio_url: portfolioCheck.value,
    },
  };
}

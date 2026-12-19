import { sanitizeText } from '../utils/security.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateSignup(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid registration payload.' };
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';
  const cleanName = sanitizeText(typeof body.name === 'string' ? body.name : '', 80)
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  if (!rawEmail || !rawPassword || !cleanName) {
    return { ok: false, error: 'Name, email, and password are required.' };
  }
  if (cleanName.length < 2) {
    return { ok: false, error: 'Name must be at least 2 characters.' };
  }
  if (rawEmail.length > 254 || !EMAIL_RE.test(rawEmail)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (rawPassword.length < 8 || rawPassword.length > 128) {
    return { ok: false, error: 'Password must be between 8 and 128 characters.' };
  }
  if (!/[A-Za-z]/.test(rawPassword) || !/\d/.test(rawPassword)) {
    return { ok: false, error: 'Password must include at least one letter and one number.' };
  }

  return {
    ok: true,
    data: { name: cleanName, email: rawEmail, password: rawPassword },
  };
}

export function validateLogin(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Please provide a valid email and password.' };
  }

  const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';

  if (!rawEmail || !rawPassword || rawEmail.length > 254 || rawPassword.length > 128 || !EMAIL_RE.test(rawEmail)) {
    return { ok: false, error: 'Please provide a valid email and password.' };
  }

  return {
    ok: true,
    data: { email: rawEmail, password: rawPassword },
  };
}

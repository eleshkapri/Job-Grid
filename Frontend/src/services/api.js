const API_BASE_URL = String(import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
const DEFAULT_TIMEOUT_MS = 15000;
const UPLOAD_TIMEOUT_MS = 45000;

function resolveApiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE_URL}${path}`;
}

const unauthorizedListeners = new Set();

export function subscribeUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

function notifyUnauthorized(url) {
  const isAuthCall =
    url.includes('/api/auth/login') ||
    url.includes('/api/auth/signup') ||
    url.includes('/api/auth/me');
  if (isAuthCall) return;
  for (const fn of unauthorizedListeners) {
    fn();
  }
}

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `jg-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Centralized API client using HttpOnly cookie credentials, CSRF custom header,
 * optional Idempotency-Key, and AbortController timeouts so requests never hang.
 */
export async function apiRequest(
  path,
  { method = 'GET', body, headers = {}, isFormData = false, idempotencyKey, timeoutMs } = {}
) {
  const reqHeaders = {
    'X-Requested-With': 'XMLHttpRequest',
    ...headers,
  };

  if (idempotencyKey) {
    reqHeaders['Idempotency-Key'] = idempotencyKey;
  }

  let payload;
  if (isFormData) {
    payload = body;
  } else if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const controller = new AbortController();
  const effectiveTimeout = timeoutMs ?? (isFormData ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS);
  const timer = setTimeout(() => controller.abort(), effectiveTimeout);

  let res;
  try {
    res = await fetch(resolveApiUrl(path), {
      method,
      headers: reqHeaders,
      credentials: 'include',
      body: payload,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      return { ok: false, status: 408, data: null, error: 'Request timed out. Please try again.' };
    }
    return { ok: false, status: 0, data: null, error: 'Network error. Please check your connection.' };
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401) {
    notifyUnauthorized(path);
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : await res.text().catch(() => null);

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      `Request failed (${res.status})`;
    return { ok: false, status: res.status, data, error: message, headers: res.headers };
  }

  return { ok: true, status: res.status, data, error: null, headers: res.headers };
}

export async function downloadProtectedFile(path, fallbackFilename) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);

  let res;
  try {
    res = await fetch(resolveApiUrl(path), {
      method: 'GET',
      credentials: 'include',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    return {
      ok: false,
      error: err?.name === 'AbortError' ? 'Download timed out. Please try again.' : 'Network error during download.',
    };
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 401) {
    notifyUnauthorized(path);
    return { ok: false, error: 'Please sign in to download this file.' };
  }

  if (!res.ok) {
    const json = await res.json().catch(() => null);
    return { ok: false, error: json?.error || `Download failed (${res.status})` };
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  return { ok: true, filename };
}

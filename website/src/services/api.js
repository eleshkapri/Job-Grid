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

/**
 * Centralized API client using HttpOnly cookie credentials + CSRF custom header.
 * No raw JWT is ever persisted in localStorage.
 */
export async function apiRequest(path, { method = 'GET', body, headers = {}, isFormData = false } = {}) {
  const reqHeaders = {
    'X-Requested-With': 'XMLHttpRequest',
    ...headers,
  };

  let payload;
  if (isFormData) {
    payload = body;
  } else if (body !== undefined) {
    reqHeaders['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const res = await fetch(path, {
    method,
    headers: reqHeaders,
    credentials: 'include',
    body: payload,
  });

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
    return { ok: false, status: res.status, data, error: message };
  }

  return { ok: true, status: res.status, data, error: null };
}

export async function downloadProtectedFile(path, fallbackFilename) {
  const res = await fetch(path, {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
  });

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

import { storage } from '../utils/storage.js';

const API_BASE = 'http://localhost:3001';

const ALLOWED_API_PREFIXES = [
  '/api/profile',
  '/api/applications',
  '/api/jobs',
  '/api/ai/status',
  '/api/ai/analyze-match',
  '/api/security/overview',
];

function isAllowedEndpoint(endpoint) {
  if (typeof endpoint !== 'string') return false;
  if (!endpoint.startsWith('/api/')) return false;
  if (endpoint.includes('..') || endpoint.includes('\\') || endpoint.includes('://')) return false;
  const pathOnly = endpoint.split('?')[0];
  return ALLOWED_API_PREFIXES.some((prefix) => pathOnly === prefix || pathOnly.startsWith(`${prefix}/`));
}

// Register message listener synchronously
chrome.runtime.onMessage.addListener((request, _sender, sendResponse) => {
  const handleMessage = async () => {
    try {
      switch (request?.type) {
        case 'LOGIN':
          return await handleLogin(request.payload || {});
        case 'LOGOUT':
          return await handleLogout();
        case 'GET_STATUS':
          return await handleGetStatus();
        case 'GET_PROFILE':
          return await handleGetProfile();
        case 'API_REQUEST':
          return await handleApiRequest(request.payload || {});
        case 'TRACK_APPLICATION':
          return await handleTrackApplication(request.payload || {});
        case 'FILL_PAGE':
          return await handleFillPage();
        default:
          throw new Error('Unknown message type');
      }
    } catch (error) {
      return { success: false, error: error.message || 'Request failed' };
    }
  };

  handleMessage().then((response) => {
    sendResponse(response);
  });

  return true;
});

async function handleLogin({ email, password }) {
  try {
    const response = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ email, password }),
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || 'Invalid email or password.');
    }

    const data = await response.json();
    await storage.setToken(data.token);
    await handleGetProfile();

    return { success: true };
  } catch (error) {
    return { success: false, error: error.message || 'Sign in failed.' };
  }
}

async function handleLogout() {
  try {
    const token = await storage.getToken();
    if (token) {
      await fetch(`${API_BASE}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      }).catch(() => {});
    }
  } finally {
    await storage.clearAll();
  }
  return { success: true };
}

async function handleGetStatus() {
  const token = await storage.getToken();
  const profile = await storage.getProfile();
  return {
    isAuthenticated: Boolean(token),
    profile,
  };
}

async function handleGetProfile() {
  const token = await storage.getToken();
  if (!token) throw new Error('Not authenticated');

  const response = await fetch(`${API_BASE}/api/profile`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!response.ok) throw new Error('Failed to fetch profile');

  const profile = await response.json();
  await storage.setProfile(profile);
  return { success: true, profile };
}

async function handleApiRequest({ endpoint, method = 'GET', body }) {
  if (!isAllowedEndpoint(endpoint)) {
    throw new Error('Disallowed API endpoint');
  }

  const token = await storage.getToken();
  if (!token) throw new Error('Not authenticated');

  const safeMethod = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(String(method).toUpperCase())
    ? String(method).toUpperCase()
    : 'GET';

  const options = {
    method: safeMethod,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
    },
  };

  if (body && safeMethod !== 'GET') {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(`${API_BASE}${endpoint}`, options);
  if (!response.ok) throw new Error(`API request failed (${response.status})`);

  const data = await response.json();
  return { success: true, data };
}

async function handleTrackApplication({ jobTitle, job_title, company, source, sourceUrl, source_url }) {
  const token = await storage.getToken();
  if (!token) return { success: false, error: 'Not authenticated' };

  try {
    const response = await fetch(`${API_BASE}/api/applications`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({
        job_title: job_title || jobTitle,
        company,
        source: source || 'Extension',
        source_url: source_url || sourceUrl || '',
        status: 'applied',
      }),
    });

    if (!response.ok) throw new Error('Failed to track application');
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function handleFillPage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    chrome.tabs.sendMessage(tab.id, { type: 'TRIGGER_AUTOFILL' });
    return { success: true };
  }
  return { success: false, error: 'No active tab found' };
}

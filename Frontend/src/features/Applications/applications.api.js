import { apiRequest, downloadProtectedFile } from '../../services/api';

export const applicationsApi = {
  list: ({ status, search } = {}) => {
    const params = new URLSearchParams();
    if (status && status !== 'all') params.set('status', status);
    if (search) params.set('search', search);
    const qs = params.toString();
    return apiRequest(qs ? `/api/applications?${qs}` : '/api/applications');
  },
  getSummary: () => apiRequest('/api/applications/summary'),
  create: (payload, { idempotencyKey } = {}) =>
    apiRequest('/api/applications', {
      method: 'POST',
      body: payload,
      idempotencyKey,
    }),
  update: (id, payload) =>
    apiRequest(`/api/applications/${id}`, {
      method: 'PATCH',
      body: payload,
    }),
  remove: (id) =>
    apiRequest(`/api/applications/${id}`, {
      method: 'DELETE',
    }),
  exportCsv: ({ status, search } = {}) => {
    const params = new URLSearchParams();
    if (status && status !== 'all') params.set('status', status);
    if (search) params.set('search', search);
    const qs = params.toString();
    return downloadProtectedFile(
      qs ? `/api/applications/export?${qs}` : '/api/applications/export',
      'job-grid-applications.csv'
    );
  },
};

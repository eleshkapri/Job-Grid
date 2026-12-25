import { apiRequest } from '../../services/api';

export const adminApi = {
  login: (email, password) =>
    apiRequest('/api/admin/login', {
      method: 'POST',
      body: { email, password },
    }),
  getOverview: () => apiRequest('/api/admin/overview'),
  listUsers: (search = '') => {
    const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
    return apiRequest(`/api/admin/users${qs}`);
  },
  setUserActive: (id, isActive) =>
    apiRequest(`/api/admin/users/${id}/status`, {
      method: 'PATCH',
      body: { is_active: Boolean(isActive) },
    }),
  listBackups: () => apiRequest('/api/admin/backups'),
  createBackup: () => apiRequest('/api/admin/backups', { method: 'POST' }),
};

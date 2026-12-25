import { apiRequest } from '../../services/api';

export const authApi = {
  getMe: () => apiRequest('/api/auth/me'),
  login: (email, password) =>
    apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    }),
  signup: (name, email, password) =>
    apiRequest('/api/auth/signup', {
      method: 'POST',
      body: { name, email, password },
    }),
  logout: () => apiRequest('/api/auth/logout', { method: 'POST' }),
};

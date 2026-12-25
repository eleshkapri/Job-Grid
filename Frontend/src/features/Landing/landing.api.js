import { apiRequest } from '../../services/api';

export const landingApi = {
  getStats: () => apiRequest('/api/stats'),
  getPreviewJobs: () => apiRequest('/api/jobs'),
};

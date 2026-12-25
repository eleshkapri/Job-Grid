import { apiRequest } from '../../services/api';

export const jobsApi = {
  list: () => apiRequest('/api/jobs'),
};

import { apiRequest, downloadProtectedFile } from '../../services/api';

export const profileApi = {
  get: () => apiRequest('/api/profile'),
  update: (payload) =>
    apiRequest('/api/profile', {
      method: 'PUT',
      body: payload,
    }),
  uploadResume: (file) => {
    const formData = new FormData();
    formData.append('resume', file);
    return apiRequest('/api/profile/resume', {
      method: 'POST',
      body: formData,
      isFormData: true,
    });
  },
  downloadResume: (fallbackName = 'resume.pdf') =>
    downloadProtectedFile('/api/profile/resume/download', fallbackName),
  deleteResume: () => apiRequest('/api/profile/resume', { method: 'DELETE' }),
};

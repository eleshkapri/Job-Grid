import { apiRequest, downloadProtectedFile } from '../../services/api';

export const atsApi = {
  listReports: () => apiRequest('/api/ai/reports'),
  getReport: (id) => apiRequest(`/api/ai/reports/${id}`),
  deleteReport: (id) => apiRequest(`/api/ai/reports/${id}`, { method: 'DELETE' }),
  exportReport: (id, fallbackName = 'job-grid-ats-report.md') =>
    downloadProtectedFile(`/api/ai/reports/${id}/export`, fallbackName),
  optimizeProfile: (targetRole) =>
    apiRequest('/api/ai/optimize-profile', {
      method: 'POST',
      body: { targetRole },
    }),
  createReport: ({ title, company, jobUrl, jobDescription, selfDescription, useSavedResume, resumeFile }) => {
    if (resumeFile) {
      const formData = new FormData();
      formData.append('title', title || '');
      formData.append('company', company || '');
      formData.append('job_url', jobUrl || '');
      formData.append('job_description', jobDescription);
      formData.append('self_description', selfDescription || '');
      formData.append('use_saved_resume', String(Boolean(useSavedResume)));
      formData.append('resume', resumeFile);
      return apiRequest('/api/ai/reports', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
    }

    return apiRequest('/api/ai/reports', {
      method: 'POST',
      body: {
        title: title || '',
        company: company || '',
        job_url: jobUrl || '',
        job_description: jobDescription,
        self_description: selfDescription || '',
        use_saved_resume: Boolean(useSavedResume),
      },
    });
  },
};

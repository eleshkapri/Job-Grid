import { useCallback, useEffect, useState } from 'react';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';
import EmptyState from '../../../components/EmptyState';
import { TableSkeleton } from '../../../components/Skeleton';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { createIdempotencyKey } from '../../../services/api';
import { applicationsApi } from '../applications.api';

const TABS = ['All', 'Applied', 'Reviewing', 'Interview', 'Offer', 'Rejected'];

const STATUS_TONE = {
  applied: 'accent',
  reviewing: 'info',
  interview: 'warn',
  offer: 'signal',
  rejected: 'danger',
};

export default function ApplicationsPage() {
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('All');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState({ tone: 'signal', text: '' });

  const [showAdd, setShowAdd] = useState(false);
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [formError, setFormError] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);
  const [newApp, setNewApp] = useState({
    job_title: '',
    company: '',
    source: 'LinkedIn',
    source_url: '',
    status: 'applied',
    notes: '',
  });

  const [editingNote, setEditingNote] = useState(null);

  const notify = (text, tone = 'signal') => {
    setToast({ tone, text });
    setTimeout(() => setToast({ tone: 'signal', text: '' }), 3000);
  };

  const loadApps = useCallback(async () => {
    const res = await applicationsApi.list();
    if (res.ok && Array.isArray(res.data)) {
      setApps(res.data);
    } else {
      notify(res.error || 'Failed to load applications.', 'danger');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (submittingAdd) return;
    setFormError('');
    setSubmittingAdd(true);
    const res = await applicationsApi.create(newApp, {
      idempotencyKey: createIdempotencyKey(),
    });
    setSubmittingAdd(false);
    if (!res.ok) {
      setFormError(res.error || 'Could not save application.');
      return;
    }
    setApps((prev) => [res.data, ...prev]);
    setNewApp({ job_title: '', company: '', source: 'LinkedIn', source_url: '', status: 'applied', notes: '' });
    setShowAdd(false);
    notify('Application saved to SQLite.');
  };

  const handleStatusChange = async (id, status) => {
    const prevApps = apps;
    setApps((curr) => curr.map((a) => (a.id === id ? { ...a, status } : a)));
    const res = await applicationsApi.update(id, { status });
    if (!res.ok) {
      setApps(prevApps);
      notify(res.error || 'Could not update status.', 'danger');
      return;
    }
    notify(`Status updated to ${status}.`);
  };

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!editingNote) return;
    const res = await applicationsApi.update(editingNote.id, { notes: editingNote.notes });
    if (!res.ok) {
      notify(res.error || 'Could not update notes.', 'danger');
      return;
    }
    setApps((prev) => prev.map((a) => (a.id === editingNote.id ? res.data : a)));
    setEditingNote(null);
    notify('Notes updated.');
  };

  const handleDelete = async (id) => {
    const prevApps = apps;
    setApps((curr) => curr.filter((a) => a.id !== id));
    const res = await applicationsApi.remove(id);
    if (!res.ok) {
      setApps(prevApps);
      notify(res.error || 'Could not delete application.', 'danger');
      return;
    }
    notify('Application removed.');
  };

  const handleExportCsv = async () => {
    const res = await applicationsApi.exportCsv({
      status: activeTab === 'All' ? 'all' : activeTab.toLowerCase(),
      search: debouncedSearch.trim(),
    });
    if (res.ok) notify(`Exported ${res.filename} (formula-safe).`);
    else notify(res.error || 'CSV export failed.', 'danger');
  };

  const countByStatus = (tab) => {
    if (tab === 'All') return apps.length;
    return apps.filter((a) => (a.status || '').toLowerCase() === tab.toLowerCase()).length;
  };

  const filtered = apps.filter((app) => {
    const q = debouncedSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      (app.job_title || '').toLowerCase().includes(q) ||
      (app.company || '').toLowerCase().includes(q) ||
      (app.source || '').toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (activeTab === 'All') return true;
    return (app.status || '').toLowerCase() === activeTab.toLowerCase();
  });

  return (
    <DashboardLayout>
      {toast.text && (
        <div
          className="fixed bottom-6 right-4 sm:right-6 z-50 jg-card px-4 py-3 text-xs font-medium shadow-[var(--shadow-lg)]"
          style={{
            borderColor: toast.tone === 'danger' ? 'var(--danger-border)' : 'var(--accent-border)',
            color: toast.tone === 'danger' ? 'var(--danger)' : 'var(--text-primary)',
          }}
        >
          {toast.text}
        </div>
      )}

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
          <div>
            <span className="jg-label text-[var(--accent)]">Owner-Scoped CRUD</span>
            <h1 className="text-2xl sm:text-4xl font-bold text-[var(--text-primary)] mt-1">
              Application Tracker
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Update stages, store interview notes, and export formula-safe CSV reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleExportCsv} className="jg-btn-secondary text-xs py-2.5 px-4">
              Export CSV
            </button>
            <button type="button" onClick={() => setShowAdd(true)} className="jg-btn-primary text-xs py-2.5 px-5">
              + Add Application
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`jg-card p-3.5 text-left transition-all cursor-pointer ${
                activeTab === tab
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-tertiary)]">
                {tab}
              </div>
              <div className="text-2xl font-bold font-mono text-[var(--text-primary)] mt-1">
                {countByStatus(tab)}
              </div>
            </button>
          ))}
        </div>

        {/* Table Card */}
        <div className="jg-card overflow-hidden">
          <div className="p-4 border-b border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[var(--bg-subtle)]">
            <span className="text-xs font-mono text-[var(--text-secondary)]">
              Showing {filtered.length} of {apps.length} records
            </span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by role, company, or portal..."
              className="jg-input sm:w-72 py-1.5 text-xs rounded-full"
            />
          </div>

          {loading ? (
            <TableSkeleton rows={6} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title="No applications match"
              description="Add a manual application or browse live ATS postings to start tracking."
              action={
                <button type="button" onClick={() => setShowAdd(true)} className="jg-btn-primary text-xs">
                  Add Application
                </button>
              }
            />
          ) : (
            <>
              {/* Mobile cards */}
              <div className="md:hidden divide-y divide-[var(--border-hairline)]">
                {filtered.map((app) => {
                  const st = (app.status || 'applied').toLowerCase();
                  return (
                    <div key={app.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[var(--text-primary)]">{app.job_title}</div>
                          <div className="text-xs font-medium text-[var(--accent)]">{app.company}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(app.id)}
                          className="text-xs font-mono text-[var(--danger)] hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <select
                          value={st}
                          onChange={(e) => handleStatusChange(app.id, e.target.value)}
                          className="jg-input py-1 px-2.5 text-xs w-auto rounded-full font-semibold"
                        >
                          <option value="applied">Applied</option>
                          <option value="reviewing">Reviewing</option>
                          <option value="interview">Interview</option>
                          <option value="offer">Offer</option>
                          <option value="rejected">Rejected</option>
                        </select>
                        <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-tertiary)]">
                          <span className="capitalize">{app.source || 'Manual'}</span>
                          <span>·</span>
                          <span>{String(app.applied_at || '').split(/[T ]/)[0]}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingNote({ id: app.id, job_title: app.job_title, notes: app.notes || '' })}
                        className="w-full text-left jg-panel p-2.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                      >
                        {app.notes || 'Add interview note...'}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)] bg-[var(--bg-subtle)]/50">
                      <th className="py-3 px-5">Role &amp; Company</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Source</th>
                      <th className="py-3 px-4">Applied</th>
                      <th className="py-3 px-4">Notes</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                    {filtered.map((app) => {
                      const st = (app.status || 'applied').toLowerCase();
                      return (
                        <tr key={app.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                          <td className="py-3.5 px-5">
                            <div className="font-semibold text-[var(--text-primary)]">{app.job_title}</div>
                            <div className="text-xs font-medium text-[var(--accent)]">{app.company}</div>
                          </td>
                          <td className="py-3.5 px-4">
                            <select
                              value={st}
                              onChange={(e) => handleStatusChange(app.id, e.target.value)}
                              aria-label={`Status for ${app.job_title}`}
                              className="jg-input py-1 px-3 text-xs w-auto rounded-full font-semibold"
                            >
                              <option value="applied">Applied</option>
                              <option value="reviewing">Reviewing</option>
                              <option value="interview">Interview</option>
                              <option value="offer">Offer</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusPill tone={STATUS_TONE[st] || 'neutral'}>
                              {app.source || 'Manual'}
                            </StatusPill>
                          </td>
                          <td className="py-3.5 px-4 text-xs font-mono text-[var(--text-tertiary)]">
                            {String(app.applied_at || '').split(/[T ]/)[0] || 'Today'}
                          </td>
                          <td className="py-3.5 px-4 max-w-[200px]">
                            <button
                              type="button"
                              onClick={() => setEditingNote({ id: app.id, job_title: app.job_title, notes: app.notes || '' })}
                              className="text-xs text-[var(--text-secondary)] hover:text-[var(--accent)] truncate max-w-full block text-left cursor-pointer"
                            >
                              {app.notes || '+ Add note'}
                            </button>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-3">
                            {app.source_url && (
                              <a
                                href={app.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-mono text-[var(--accent)] hover:underline"
                              >
                                Link ↗
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(app.id)}
                              className="text-xs font-mono text-[var(--danger)] hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add Application Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="jg-card w-full max-w-md p-6 shadow-[var(--shadow-lg)] animate-jg-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[var(--text-primary)]">Add Application</h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="w-8 h-8 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="mb-3 p-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs">
                {formError}
              </div>
            )}

            <form onSubmit={handleAdd} className="space-y-3.5">
              <div>
                <label className="jg-label">Job Title *</label>
                <input
                  type="text"
                  required
                  className="jg-input"
                  value={newApp.job_title}
                  onChange={(e) => setNewApp({ ...newApp, job_title: e.target.value })}
                  placeholder="Full Stack Engineer"
                />
              </div>
              <div>
                <label className="jg-label">Company *</label>
                <input
                  type="text"
                  required
                  className="jg-input"
                  value={newApp.company}
                  onChange={(e) => setNewApp({ ...newApp, company: e.target.value })}
                  placeholder="Stripe"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="jg-label">Source</label>
                  <select
                    className="jg-input"
                    value={newApp.source}
                    onChange={(e) => setNewApp({ ...newApp, source: e.target.value })}
                  >
                    <option value="LinkedIn">LinkedIn</option>
                    <option value="Naukri">Naukri</option>
                    <option value="Greenhouse">Greenhouse</option>
                    <option value="Lever">Lever</option>
                    <option value="Ashby">Ashby</option>
                    <option value="Workable">Workable</option>
                    <option value="Manual">Manual</option>
                  </select>
                </div>
                <div>
                  <label className="jg-label">Status</label>
                  <select
                    className="jg-input"
                    value={newApp.status}
                    onChange={(e) => setNewApp({ ...newApp, status: e.target.value })}
                  >
                    <option value="applied">Applied</option>
                    <option value="reviewing">Reviewing</option>
                    <option value="interview">Interview</option>
                    <option value="offer">Offer</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="jg-label">Posting URL (Optional)</label>
                <input
                  type="url"
                  className="jg-input"
                  value={newApp.source_url}
                  onChange={(e) => setNewApp({ ...newApp, source_url: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="jg-label">Notes</label>
                <textarea
                  rows={3}
                  className="jg-input"
                  value={newApp.notes}
                  onChange={(e) => setNewApp({ ...newApp, notes: e.target.value })}
                  placeholder="Referral name, interview round dates..."
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="jg-btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" disabled={submittingAdd} className="jg-btn-primary text-xs">
                  {submittingAdd ? 'Saving…' : 'Save Application'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Notes Modal */}
      {editingNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="jg-card w-full max-w-md p-6 shadow-[var(--shadow-lg)] animate-jg-in">
            <h3 className="text-base font-bold text-[var(--text-primary)] mb-1">
              Notes · {editingNote.job_title}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mb-4">
              Sanitized server-side and scoped strictly to your account.
            </p>
            <form onSubmit={handleSaveNote} className="space-y-4">
              <textarea
                rows={4}
                className="jg-input"
                value={editingNote.notes}
                onChange={(e) => setEditingNote({ ...editingNote, notes: e.target.value })}
                placeholder="Recruiter contact, coding round feedback, follow-up date..."
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEditingNote(null)} className="jg-btn-secondary text-xs">
                  Cancel
                </button>
                <button type="submit" className="jg-btn-primary text-xs">
                  Save Notes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

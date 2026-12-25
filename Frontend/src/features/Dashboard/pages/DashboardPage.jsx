import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';
import EmptyState from '../../../components/EmptyState';
import { StatCardsSkeleton, TableSkeleton } from '../../../components/Skeleton';
import { useAuth } from '../../Auth/hooks/useAuth';
import { applicationsApi } from '../../Applications/applications.api';

const STATUS_TONE = {
  applied: 'accent',
  reviewing: 'info',
  interview: 'warn',
  offer: 'signal',
  rejected: 'danger',
};

const STAGE_ORDER = ['applied', 'reviewing', 'interview', 'offer', 'rejected'];

export default function DashboardPage() {
  const { user } = useAuth();
  const [applications, setApplications] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    byStatus: { applied: 0, reviewing: 0, interview: 0, offer: 0, rejected: 0 },
    bySource: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([applicationsApi.list(), applicationsApi.getSummary()])
      .then(([listRes, sumRes]) => {
        if (!active) return;
        if (listRes.ok && Array.isArray(listRes.data)) setApplications(listRes.data);
        else setError(listRes.error || 'Could not load applications.');
        if (sumRes.ok && sumRes.data) setSummary(sumRes.data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeCount = (summary.byStatus.applied || 0) + (summary.byStatus.reviewing || 0);
  const maxStage = Math.max(...STAGE_ORDER.map((s) => summary.byStatus[s] || 0), 1);
  const recent = applications.slice(0, 6);

  return (
    <DashboardLayout>
      <div className="space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
          <div>
            <span className="jg-label text-[var(--accent)]">Candidate Workspace</span>
            <h1 className="text-2xl sm:text-4xl font-bold text-[var(--text-primary)] mt-1">
              Welcome back, <span className="font-editorial italic font-normal">{(user?.name || 'Candidate').split(' ')[0]}</span>
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Real-time SQLite pipeline overview scoped exclusively to your account.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/ats" className="jg-btn-primary text-xs sm:text-sm py-2.5 px-5">
              ATS &amp; Prep Studio →
            </Link>
            <Link to="/jobs" className="jg-btn-secondary text-xs sm:text-sm py-2.5 px-4">
              Browse Jobs
            </Link>
            <Link to="/profile" className="jg-btn-secondary text-xs sm:text-sm py-2.5 px-4">
              Resume Vault
            </Link>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-medium">
            {error}
          </div>
        )}

        {/* KPI Grid */}
        {loading ? (
          <StatCardsSkeleton count={4} />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Total Tracked', value: summary.total, note: 'All submissions', tone: 'neutral' },
              { label: 'Active Pipeline', value: activeCount, note: 'Applied & reviewing', tone: 'accent' },
              { label: 'Interviews', value: summary.byStatus.interview || 0, note: 'In progress', tone: 'warn' },
              { label: 'Offers', value: summary.byStatus.offer || 0, note: 'Received', tone: 'signal' },
            ].map((stat) => (
              <div key={stat.label} className="jg-card p-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="jg-label mb-0">{stat.label}</span>
                </div>
                <div className="text-3xl sm:text-4xl font-bold font-mono text-[var(--text-primary)] leading-none">
                  {stat.value}
                </div>
                <div className="pt-1">
                  <StatusPill tone={stat.tone}>{stat.note}</StatusPill>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Analytics Bento Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Pipeline Distribution */}
          <div className="lg:col-span-7 jg-card p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[var(--text-primary)]">Pipeline Distribution</h2>
                <p className="text-xs text-[var(--text-secondary)]">Applications by current stage</p>
              </div>
              <Link to="/applications" className="text-xs font-semibold text-[var(--accent)] hover:underline">
                Manage pipeline →
              </Link>
            </div>

            <div className="space-y-3.5">
              {STAGE_ORDER.map((stage) => {
                const count = summary.byStatus[stage] || 0;
                const pct = count > 0 ? Math.max(6, Math.round((count / maxStage) * 100)) : 0;
                return (
                  <div key={stage} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium capitalize text-[var(--text-primary)]">{stage}</span>
                      <span className="font-mono text-[var(--text-secondary)]">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            stage === 'offer'
                              ? 'var(--signal)'
                              : stage === 'interview'
                                ? 'var(--warn)'
                                : stage === 'rejected'
                                  ? 'var(--danger)'
                                  : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sources Breakdown */}
          <div className="lg:col-span-5 jg-card p-6 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">By Portal Source</h2>
              <p className="text-xs text-[var(--text-secondary)]">Where your applications originate</p>
            </div>

            {summary.bySource.length === 0 ? (
              <div className="jg-panel p-5 text-center text-xs text-[var(--text-secondary)]">
                Track your first application to populate source telemetry.
              </div>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)]">
                {summary.bySource.slice(0, 6).map((src) => (
                  <div key={src.source} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="capitalize font-medium text-[var(--text-primary)]">{src.source}</span>
                    <span className="font-mono text-xs px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                      {src.count}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <Link to="/ats" className="jg-panel px-4 py-3 flex items-center justify-between text-xs hover:border-[var(--border-strong)] transition-colors">
              <span className="font-medium text-[var(--text-primary)]">ATS &amp; Referral Studio</span>
              <StatusPill tone="accent">Open ↗</StatusPill>
            </Link>
          </div>
        </div>

        {/* Recent Applications Table */}
        <div className="jg-card overflow-hidden">
          <div className="px-6 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
            <h2 className="text-base font-bold text-[var(--text-primary)]">Recent Applications</h2>
            <Link to="/applications" className="jg-btn-ghost text-xs py-1.5 px-3">
              View all →
            </Link>
          </div>

          {loading ? (
            <TableSkeleton rows={5} />
          ) : recent.length === 0 ? (
            <EmptyState
              title="No applications tracked yet"
              description="Discover live Greenhouse, Lever, Ashby, or Workable postings and log your first submission."
              action={
                <Link to="/jobs" className="jg-btn-primary text-xs">
                  Browse Live Jobs
                </Link>
              }
            />
          ) : (
            <>
              {/* Mobile cards */}
              <div className="sm:hidden divide-y divide-[var(--border-hairline)]">
                {recent.map((app) => {
                  const st = (app.status || 'applied').toLowerCase();
                  return (
                    <div key={app.id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-[var(--text-primary)] truncate">
                            {app.job_title}
                          </div>
                          <div className="text-xs text-[var(--accent)] font-medium">{app.company}</div>
                        </div>
                        <StatusPill tone={STATUS_TONE[st] || 'neutral'}>
                          {st.charAt(0).toUpperCase() + st.slice(1)}
                        </StatusPill>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-tertiary)]">
                        <span>{String(app.applied_at || '').split(/[T ]/)[0] || 'Today'}</span>
                        <span className="capitalize">{app.source || 'Manual'}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                      <th className="py-3 px-6">Role</th>
                      <th className="py-3 px-4">Company</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Source</th>
                      <th className="py-3 px-6 text-right">Applied</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                    {recent.map((app) => {
                      const st = (app.status || 'applied').toLowerCase();
                      return (
                        <tr key={app.id} className="hover:bg-[var(--bg-subtle)]/50 transition-colors">
                          <td className="py-3.5 px-6 font-semibold text-[var(--text-primary)]">{app.job_title}</td>
                          <td className="py-3.5 px-4 text-[var(--text-secondary)]">{app.company}</td>
                          <td className="py-3.5 px-4">
                            <StatusPill tone={STATUS_TONE[st] || 'neutral'}>
                              {st.charAt(0).toUpperCase() + st.slice(1)}
                            </StatusPill>
                          </td>
                          <td className="py-3.5 px-4 capitalize text-xs font-mono text-[var(--text-secondary)]">
                            {app.source || 'Manual'}
                          </td>
                          <td className="py-3.5 px-6 text-right text-xs font-mono text-[var(--text-tertiary)]">
                            {String(app.applied_at || '').split(/[T ]/)[0] || 'Today'}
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
    </DashboardLayout>
  );
}

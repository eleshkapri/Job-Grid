import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';
import EmptyState from '../../../components/EmptyState';
import { CardGridSkeleton } from '../../../components/Skeleton';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { createIdempotencyKey } from '../../../services/api';
import { useAuth } from '../../Auth/hooks/useAuth';
import { profileApi } from '../../Profile/profile.api';
import { applicationsApi } from '../../Applications/applications.api';
import { jobsApi } from '../jobs.api';

const POPULAR_LOCATIONS = [
  'All',
  'Remote',
  'Bangalore, India',
  'Delhi NCR, India',
  'Mumbai, India',
  'Hyderabad, India',
  'San Francisco, CA',
  'New York, NY',
];

const SOURCE_FILTERS = ['All', 'Greenhouse', 'Lever', 'Ashby', 'Workable', 'Remote', 'On-site'];

const SOURCE_TONE = {
  greenhouse: 'signal',
  lever: 'info',
  ashby: 'accent',
  workable: 'warn',
};

const PAGE_SIZE = 12;

export default function JobsPage() {
  const { isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();

  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [location, setLocation] = useState(searchParams.get('location') || 'All');
  const [customLoc, setCustomLoc] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');
  const [selectedJob, setSelectedJob] = useState(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [toast, setToast] = useState('');
  const debouncedSearch = useDebouncedValue(search, 220);

  useEffect(() => {
    let active = true;
    jobsApi
      .list()
      .then((res) => {
        if (active && res.ok && Array.isArray(res.data)) {
          setJobs(res.data);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || searchParams.get('location')) return;
    profileApi.get().then((res) => {
      if (res.ok && res.data) {
        if (res.data.preferred_location) setLocation(res.data.preferred_location);
        if (typeof res.data.remote_only === 'boolean') setRemoteOnly(res.data.remote_only);
      }
    });
  }, [isAuthenticated, searchParams]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const handleLaunchAndTrack = async (job) => {
    if (isAuthenticated) {
      const res = await applicationsApi.create(
        {
          job_title: job.title,
          company: job.company,
          source: job.source,
          source_url: job.url,
          status: 'applied',
        },
        { idempotencyKey: createIdempotencyKey() }
      );
      if (res.ok) {
        showToast(`Tracked "${job.title}" at ${job.company}.`);
      } else {
        showToast(res.error || 'Opened portal (tracking failed).');
      }
    } else {
      showToast('Sign in to automatically track applications in SQLite.');
    }
    setSelectedJob(null);
  };

  const effectiveLocation = remoteOnly ? 'Remote' : location !== 'All' ? location : '';
  const searchKeyword = search.trim() || 'Software Engineer';
  const cleanCity = effectiveLocation
    ? effectiveLocation.split(',')[0].trim().toLowerCase().replace(/\s+/g, '-')
    : '';

  const linkedinUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(searchKeyword)}${
    effectiveLocation ? `&location=${encodeURIComponent(effectiveLocation)}` : ''
  }`;
  const naukriUrl = cleanCity
    ? `https://www.naukri.com/${searchKeyword.toLowerCase().replace(/\s+/g, '-')}-jobs-in-${cleanCity}`
    : `https://www.naukri.com/${searchKeyword.toLowerCase().replace(/\s+/g, '-')}-jobs`;

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [debouncedSearch, location, remoteOnly, activeFilter]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const loc = location !== 'All' ? location.toLowerCase() : '';
    return jobs.filter((job) => {
      const title = (job.title || '').toLowerCase();
      const company = (job.company || '').toLowerCase();
      const jobLoc = (job.location || '').toLowerCase();
      const src = (job.source || '').toLowerCase();
      const type = (job.type || '').toLowerCase();

      if (q && !title.includes(q) && !company.includes(q) && !jobLoc.includes(q)) return false;
      if (remoteOnly && !jobLoc.includes('remote') && type !== 'remote') return false;
      if (!remoteOnly && loc && !jobLoc.includes(loc) && !jobLoc.includes(loc.split(',')[0])) return false;

      if (activeFilter === 'Greenhouse') return src === 'greenhouse';
      if (activeFilter === 'Lever') return src === 'lever';
      if (activeFilter === 'Ashby') return src === 'ashby';
      if (activeFilter === 'Workable') return src === 'workable';
      if (activeFilter === 'Remote') return jobLoc.includes('remote') || type === 'remote';
      if (activeFilter === 'On-site') return !jobLoc.includes('remote') && type !== 'remote';
      return true;
    });
  }, [jobs, debouncedSearch, location, remoteOnly, activeFilter]);

  const visibleJobs = filtered.slice(0, visibleCount);
  const hasMoreJobs = visibleCount < filtered.length;

  return (
    <DashboardLayout>
      {toast && (
        <div className="fixed bottom-6 right-4 sm:right-6 z-50 jg-card px-4 py-3 text-xs font-medium text-[var(--text-primary)] border-[var(--accent-border)] shadow-[var(--shadow-lg)]">
          {toast}
        </div>
      )}

      <div className="space-y-6 sm:space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[var(--border-hairline)] pb-6">
          <div>
            <span className="jg-label text-[var(--accent)]">Live Discovery Feed</span>
            <h1 className="text-2xl sm:text-4xl font-bold text-[var(--text-primary)] mt-1">
              Find Openings
            </h1>
            <p className="text-sm text-[var(--text-secondary)] mt-1">
              Deduplicated public boards from Greenhouse, Lever, Ashby, and Workable + pre-filled LinkedIn &amp; Naukri searches.
            </p>
          </div>
          <span className="text-xs font-mono text-[var(--text-tertiary)] shrink-0">
            {loading ? 'Fetching boards...' : `${filtered.length} openings shown`}
          </span>
        </div>

        {/* Filter Dock */}
        <div className="jg-card p-4 sm:p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search role, company, or location (e.g. Stripe, React)..."
              className="jg-input flex-1"
            />
            <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)] cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={remoteOnly}
                onChange={(e) => setRemoteOnly(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Remote Only
            </label>
          </div>

          {/* Location Pills */}
          <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-[var(--border-hairline)]">
            {POPULAR_LOCATIONS.map((loc) => (
              <button
                key={loc}
                type="button"
                onClick={() => {
                  setRemoteOnly(false);
                  setLocation(loc);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                  location === loc && !remoteOnly
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                }`}
              >
                {loc}
              </button>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customLoc.trim()) {
                  setRemoteOnly(false);
                  setLocation(customLoc.trim());
                  setCustomLoc('');
                }
              }}
              className="flex items-center gap-1.5 ml-auto w-full sm:w-auto mt-2 sm:mt-0"
            >
              <input
                type="text"
                value={customLoc}
                onChange={(e) => setCustomLoc(e.target.value)}
                placeholder="Custom city..."
                className="jg-input py-1 px-3 text-xs rounded-full sm:w-40"
              />
              <button type="submit" className="jg-btn-secondary py-1 px-3 text-xs">
                Set
              </button>
            </form>
          </div>

          {/* Source Filter Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto jg-no-scrollbar pt-3 border-t border-[var(--border-hairline)]">
            {SOURCE_FILTERS.map((filter) => (
              <button
                key={filter}
                type="button"
                onClick={() => setActiveFilter(filter)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                  activeFilter === filter
                    ? 'bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]'
                    : 'bg-transparent text-[var(--text-secondary)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        </div>

        {/* External Search Launch Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="jg-card jg-card-hover p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="jg-label mb-0 text-[var(--info)]">LinkedIn Easy Apply</span>
                <StatusPill tone="info">MV3 Ready</StatusPill>
              </div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Search “{searchKeyword}”{effectiveLocation ? ` in ${effectiveLocation}` : ''}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Opens LinkedIn directly in your own browser session—zero passwords shared.
              </p>
            </div>
            <a
              href={linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="jg-btn-secondary w-full text-xs py-2.5"
            >
              Open LinkedIn Search ↗
            </a>
          </div>

          <div className="jg-card jg-card-hover p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="jg-label mb-0 text-[var(--accent)]">Naukri.com</span>
                <StatusPill tone="signal">MV3 Ready</StatusPill>
              </div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Search “{searchKeyword}”{effectiveLocation ? ` in ${effectiveLocation}` : ''}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Launches Naukri results pre-filled with your active keyword and city.
              </p>
            </div>
            <a
              href={naukriUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="jg-btn-secondary w-full text-xs py-2.5"
            >
              Open Naukri Search ↗
            </a>
          </div>
        </div>

        {/* Job Cards Grid */}
        {loading ? (
          <CardGridSkeleton count={8} />
        ) : filtered.length === 0 ? (
          <div className="jg-card">
            <EmptyState
              title="No matching openings"
              description="Try clearing the location filter or switching back to all ATS sources."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setLocation('All');
                    setRemoteOnly(false);
                    setActiveFilter('All');
                  }}
                  className="jg-btn-secondary text-xs"
                >
                  Reset filters
                </button>
              }
            />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {visibleJobs.map((job) => (
                <article
                  key={job.id}
                  className="jg-card jg-card-hover p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-center font-bold text-sm text-[var(--text-primary)] shrink-0">
                        {(job.company || 'C').charAt(0).toUpperCase()}
                      </div>
                      <StatusPill tone={SOURCE_TONE[job.source] || 'neutral'}>
                        {job.source}
                      </StatusPill>
                    </div>

                    <div>
                      <h3 className="font-bold text-sm sm:text-[15px] text-[var(--text-primary)] leading-snug line-clamp-2">
                        {job.title}
                      </h3>
                      <p className="text-xs font-semibold text-[var(--accent)] mt-1 truncate">
                        {job.company}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-[var(--border-hairline)]">
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] gap-2">
                      <span className="truncate">{job.location || 'Remote'}</span>
                      <span className="font-mono shrink-0">{job.type}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedJob(job)}
                      className="jg-btn-secondary w-full py-2 text-xs"
                    >
                      Apply &amp; Track →
                    </button>
                  </div>
                </article>
              ))}
            </div>

            {hasMoreJobs && (
              <div className="flex flex-col items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="jg-btn-secondary px-6 py-2.5 text-xs"
                >
                  Show more ({filtered.length - visibleJobs.length} remaining)
                </button>
                <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
                  Showing {visibleJobs.length} of {filtered.length}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Launch & Track Modal */}
      {selectedJob && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="jg-card w-full max-w-md p-6 space-y-5 shadow-[var(--shadow-lg)] animate-jg-in">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <StatusPill tone={SOURCE_TONE[selectedJob.source] || 'neutral'} className="mb-2">
                  {selectedJob.source}
                </StatusPill>
                <h3 className="text-lg font-bold text-[var(--text-primary)] leading-snug">
                  {selectedJob.title}
                </h3>
                <p className="text-xs font-medium text-[var(--accent)] mt-0.5">
                  {selectedJob.company} · {selectedJob.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedJob(null)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="jg-panel p-4 text-xs text-[var(--text-secondary)] leading-relaxed">
              Opening this verified link launches the employer’s direct portal. {isAuthenticated
                ? 'We will log this application in your SQLite tracker immediately.'
                : 'Sign in first if you want this application logged to your tracker.'}
            </div>

            <div className="flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-center gap-2">
              <Link
                to={`/ats?title=${encodeURIComponent(selectedJob.title || '')}&company=${encodeURIComponent(selectedJob.company || '')}&url=${encodeURIComponent(selectedJob.url || '')}`}
                className="jg-btn-ghost text-xs py-2 px-3 text-[var(--accent)]"
              >
                ATS Prep &amp; Referral →
              </Link>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedJob(null)}
                  className="jg-btn-secondary text-xs py-2.5 px-4"
                >
                  Cancel
                </button>
                <a
                  href={selectedJob.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleLaunchAndTrack(selectedJob)}
                  className="jg-btn-primary text-xs py-2.5 px-5"
                >
                  Launch Portal &amp; Track ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

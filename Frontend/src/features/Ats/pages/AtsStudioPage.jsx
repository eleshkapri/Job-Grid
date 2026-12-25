import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';
import EmptyState from '../../../components/EmptyState';
import { CardGridSkeleton } from '../../../components/Skeleton';
import { createIdempotencyKey } from '../../../services/api';
import { profileApi } from '../../Profile/profile.api';
import { atsApi } from '../ats.api';
import AgentRagPanel from '../components/AgentRagPanel';

function scoreTone(score) {
  if (score >= 75) return 'signal';
  if (score >= 55) return 'warn';
  return 'danger';
}

export default function AtsStudioPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fileRef = useRef(null);

  const [title, setTitle] = useState(searchParams.get('title') || '');
  const [company, setCompany] = useState(searchParams.get('company') || '');
  const [jobUrl, setJobUrl] = useState(searchParams.get('url') || '');
  const [jobDescription, setJobDescription] = useState('');
  const [selfDescription, setSelfDescription] = useState('');
  const [resumeFile, setResumeFile] = useState(null);
  const [useSavedResume, setUseSavedResume] = useState(true);
  const [dragOver, setDragOver] = useState(false);

  const [profileMeta, setProfileMeta] = useState({ hasResume: false, resumeName: '', skillCount: 0 });
  const [reports, setReports] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [activeMode, setActiveMode] = useState('builder');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([profileApi.get(), atsApi.listReports()])
      .then(([profRes, repRes]) => {
        if (profRes.ok && profRes.data) {
          setProfileMeta({
            hasResume: Boolean(profRes.data.has_resume),
            resumeName: profRes.data.resume_original_name || 'Saved Resume',
            skillCount: Array.isArray(profRes.data.skills) ? profRes.data.skills.length : 0,
          });
        }
        if (repRes.ok && Array.isArray(repRes.data?.reports)) {
          setReports(repRes.data.reports);
        }
      })
      .finally(() => setLoadingList(false));
  }, []);

  const handleFilePick = (file) => {
    if (!file) return;
    setError('');
    setResumeFile(file);
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError('');

    if (jobDescription.trim().length < 20) {
      setError('Paste the target job description (at least 20 characters).');
      return;
    }

    setGenerating(true);
    const [res] = await Promise.all([
      atsApi.createReport({
        title: title.trim(),
        company: company.trim(),
        jobUrl: jobUrl.trim(),
        jobDescription: jobDescription.trim(),
        selfDescription: selfDescription.trim(),
        useSavedResume,
        resumeFile,
        idempotencyKey: createIdempotencyKey(),
      }),
      // Brief pause so the multi-ring analysis state reads cleanly without flicker
      new Promise((resolve) => setTimeout(resolve, 650)),
    ]);

    if (res.ok && res.data?.report?.id) {
      navigate(`/ats/${res.data.report.id}`);
      return;
    }

    setGenerating(false);
    setError(res.error || 'Could not generate ATS report.');
  };

  const handleDeleteReport = async (e, id) => {
    e.stopPropagation();
    e.preventDefault();
    const prevReports = reports;
    setReports((curr) => curr.filter((r) => r.id !== id));
    const res = await atsApi.deleteReport(id);
    if (!res.ok) {
      setReports(prevReports);
      setError(res.error || 'Could not delete report.');
    }
  };

  // Multi-ring animated analysis loader inspired by Resume-GenAI/Home.jsx
  if (generating) {
    return (
      <DashboardLayout>
        <div className="min-h-[65vh] flex flex-col items-center justify-center text-center px-4 gap-6 animate-jg-in" aria-live="polite" aria-busy="true">
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg className="absolute inset-0 w-full h-full animate-spin" style={{ animationDuration: '9s' }} viewBox="0 0 160 160">
              <circle cx="80" cy="80" r="74" fill="none" stroke="var(--border-hairline)" strokeWidth="2" />
              <circle cx="80" cy="80" r="74" fill="none" stroke="var(--accent)" strokeWidth="3" strokeDasharray="110 360" strokeLinecap="round" />
            </svg>
            <svg className="absolute inset-3 w-[calc(100%-24px)] h-[calc(100%-24px)] animate-spin" style={{ animationDuration: '6s', animationDirection: 'reverse' }} viewBox="0 0 144 144">
              <circle cx="72" cy="72" r="64" fill="none" stroke="var(--border-strong)" strokeWidth="1.5" strokeDasharray="6 8" />
              <circle cx="72" cy="72" r="64" fill="none" stroke="var(--info)" strokeWidth="2.5" strokeDasharray="70 330" strokeLinecap="round" />
            </svg>
            <div className="w-20 h-20 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] flex flex-col items-center justify-center">
              <span className="font-mono text-xs font-bold text-[var(--accent)]">ATS</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] animate-ping mt-1" />
            </div>
          </div>

          <div className="space-y-2 max-w-md">
            <h1 className="font-editorial text-3xl sm:text-4xl text-[var(--text-primary)]">
              Analyzing <em className="italic font-normal">role alignment</em>
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">
              Scoring weighted JD keywords, flagging skill gaps by severity, crafting interview Q&amp;A, 5-day roadmap, and cold referral email drafts.
            </p>
          </div>

          <div className="jg-panel px-4 py-2 text-xs font-mono text-[var(--text-secondary)] max-w-md truncate">
            Target: <strong className="text-[var(--text-primary)]">{title || company || 'Selected role'}</strong>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Header */}
        <header className="text-center max-w-2xl mx-auto space-y-3 pt-2">
          <StatusPill tone="accent" pulse>Resume-GenAI Architecture · SQLite WAL</StatusPill>
          <h1 className="font-editorial text-4xl sm:text-6xl leading-[1.04] text-[var(--text-primary)]">
            ATS Match <em className="italic font-normal">&amp;</em> Interview Studio
          </h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Paste any job description, pair it with your resume vault or quick bio, and get a saved match score, severity-ranked skill gaps, tailored Q&amp;A, a 5-day prep roadmap, and cold referral email templates.
          </p>
          <div className="inline-flex p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] gap-1 mt-2">
            {[
              { id: 'builder', label: 'ATS Report Builder' },
              { id: 'agent', label: 'AI Agent, RAG & SFT' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setActiveMode(m.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  activeMode === m.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </header>

        {activeMode === 'agent' ? (
          <AgentRagPanel />
        ) : (
        <>
        {/* Main Split Input Card (matches Resume-GenAI/Home.jsx) */}
        <form onSubmit={handleGenerate} className="jg-card overflow-hidden shadow-[var(--shadow-md)]">
          {error && (
            <div
              role="alert"
              className="mx-6 mt-6 p-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-medium"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left Panel: Target Job Description */}
            <section className="lg:col-span-6 p-6 sm:p-8 space-y-4 lg:border-r border-b lg:border-b-0 border-[var(--border-hairline)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[var(--text-primary)]">
                  Target Job Description
                </h2>
                <StatusPill tone="warn">Required</StatusPill>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="jg-label">Role Title</label>
                  <input
                    type="text"
                    className="jg-input text-xs sm:text-sm"
                    placeholder="e.g. Full Stack Engineer"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div>
                  <label className="jg-label">Company</label>
                  <input
                    type="text"
                    className="jg-input text-xs sm:text-sm"
                    placeholder="e.g. Accenture, Stripe"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="jg-label">Job Posting Link / ID (Used in Referral Email)</label>
                <input
                  type="url"
                  className="jg-input text-xs sm:text-sm"
                  placeholder="https://careers.company.com/jobs/12345"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="jg-label mb-0">Job Description *</label>
                  <span className="text-[11px] font-mono text-[var(--text-tertiary)]">
                    {jobDescription.length} / 5000
                  </span>
                </div>
                <textarea
                  required
                  maxLength={5000}
                  rows={8}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  className="jg-input resize-y leading-relaxed text-xs sm:text-sm"
                  placeholder="Paste the full job description here — required skills, responsibilities, and nice-to-haves..."
                />
              </div>
            </section>

            {/* Right Panel: Your Profile & Resume */}
            <section className="lg:col-span-6 p-6 sm:p-8 space-y-5 flex flex-col justify-between">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">Your Profile</h2>
                  <StatusPill tone="signal">Best Results</StatusPill>
                </div>

                {/* Upload Dropzone */}
                <div
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    handleFilePick(e.dataTransfer.files?.[0]);
                  }}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-colors ${
                    dragOver
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--bg-subtle)]/60'
                  }`}
                >
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {resumeFile ? `Selected: ${resumeFile.name}` : 'Click to upload or drag & drop resume'}
                  </p>
                  <p className="text-xs font-mono text-[var(--text-tertiary)] mt-1">
                    PDF, DOC, or DOCX · max 5 MB · magic-byte verified
                  </p>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.doc,.docx"
                    className="hidden"
                    onChange={(e) => handleFilePick(e.target.files?.[0])}
                  />
                </div>

                {resumeFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setResumeFile(null);
                      if (fileRef.current) fileRef.current.value = '';
                    }}
                    className="text-xs font-mono text-[var(--danger)] hover:underline cursor-pointer"
                  >
                    Clear attached file
                  </button>
                )}

                {/* Saved Vault Toggle */}
                {!resumeFile && profileMeta.hasResume && (
                  <label className="jg-panel px-4 py-3 flex items-center justify-between gap-3 cursor-pointer">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        Use Private Vault Resume ({profileMeta.resumeName})
                      </div>
                      <div className="text-[11px] text-[var(--text-tertiary)]">
                        Automatically parsed without re-uploading
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={useSavedResume}
                      onChange={(e) => setUseSavedResume(e.target.checked)}
                      className="accent-[var(--accent)] w-4 h-4 shrink-0"
                    />
                  </label>
                )}

                <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--text-tertiary)]">
                  <span className="flex-1 h-px bg-[var(--border-hairline)]" />
                  <span>AND / OR</span>
                  <span className="flex-1 h-px bg-[var(--border-hairline)]" />
                </div>

                {/* Quick Self-Description */}
                <div>
                  <label className="jg-label">Quick Self-Description</label>
                  <textarea
                    maxLength={3000}
                    rows={4}
                    value={selfDescription}
                    onChange={(e) => setSelfDescription(e.target.value)}
                    className="jg-input resize-y text-xs sm:text-sm"
                    placeholder="Briefly list your tech stack, key projects, and measurable outcomes (e.g., cut API latency 40%, built React + Express + SQLite platform)..."
                  />
                </div>
              </div>

              <div className="jg-panel p-3.5 text-xs text-[var(--text-secondary)] flex items-center justify-between gap-3">
                <span>
                  Profile skills linked: <strong className="font-mono text-[var(--text-primary)]">{profileMeta.skillCount}</strong>
                </span>
                <Link to="/profile" className="font-semibold text-[var(--accent)] hover:underline whitespace-nowrap">
                  Edit Profile →
                </Link>
              </div>
            </section>
          </div>

          {/* Card Footer */}
          <div className="px-6 sm:px-8 py-4 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs font-mono text-[var(--text-tertiary)]">
              Saved privately to SQLite · Owner-scoped access (403 protected)
            </span>
            <button type="submit" className="jg-btn-primary py-2.5 px-6 text-sm">
              Generate ATS &amp; Prep Report →
            </button>
          </div>
        </form>

        {/* Recent Saved Reports Grid */}
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="jg-label text-[var(--accent)]">Saved History</span>
              <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                My Recent ATS &amp; Interview Plans
              </h2>
            </div>
            <span className="text-xs font-mono text-[var(--text-tertiary)]">
              {reports.length} saved
            </span>
          </div>

          {loadingList ? (
            <CardGridSkeleton count={3} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" />
          ) : reports.length === 0 ? (
            <div className="jg-card">
              <EmptyState
                title="No saved reports yet"
                description="Generate your first report above to save match scores, skill gap breakdowns, interview Q&A, and cold referral drafts."
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {reports.map((rep) => (
                <Link
                  key={rep.id}
                  to={`/ats/${rep.id}`}
                  className="jg-card jg-card-hover p-5 flex flex-col justify-between gap-4 group"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <StatusPill tone={scoreTone(rep.match_score)}>
                        {rep.match_score}% Match
                      </StatusPill>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteReport(e, rep.id)}
                        className="text-[11px] font-mono text-[var(--text-tertiary)] hover:text-[var(--danger)] cursor-pointer"
                        aria-label={`Delete ${rep.title}`}
                      >
                        Delete
                      </button>
                    </div>
                    <h3 className="text-base font-bold text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-1 pt-1">
                      {rep.title}
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] truncate">
                      {rep.company || 'General role'}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px] font-mono text-[var(--text-tertiary)]">
                    <span>{String(rep.created_at || '').split(/[T ]/)[0]}</span>
                    <span className="text-[var(--accent)] font-semibold">Open →</span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
        </>
        )}
      </div>
    </DashboardLayout>
  );
}

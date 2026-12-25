import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';
import { atsApi } from '../ats.api';

const SECTIONS = [
  { id: 'technical', label: 'Technical Questions' },
  { id: 'behavioral', label: 'Behavioral Questions' },
  { id: 'roadmap', label: 'Prep Roadmap' },
  { id: 'referral', label: 'Cold Referral Email' },
  { id: 'checklist', label: 'ATS Checklist' },
];

const SEVERITY_TONE = {
  high: 'danger',
  medium: 'warn',
  low: 'signal',
};

function ScoreRing({ score }) {
  const clamped = Math.min(Math.max(Number(score) || 0, 0), 100);
  const r = 44;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const stroke =
    clamped >= 75 ? 'var(--signal)' : clamped >= 55 ? 'var(--warn)' : 'var(--danger)';
  const label =
    clamped >= 75 ? 'Strong match for this role' : clamped >= 55 ? 'Moderate fit — close high gaps' : 'Low match — target core skills';

  return (
    <div className="flex flex-col items-center text-center gap-2">
      <span className="jg-label self-start mb-0">Match Score</span>
      <div className="relative w-28 h-28 flex items-center justify-center">
        <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth="8" />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={stroke}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={offset}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold font-mono text-[var(--text-primary)] leading-none">
            {clamped}
          </span>
          <span className="text-[11px] font-mono text-[var(--text-tertiary)]">%</span>
        </div>
      </div>
      <p className="text-xs font-medium text-[var(--text-secondary)]">{label}</p>
    </div>
  );
}

function renderInlineCode(text) {
  const parts = String(text || '').split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
      <code
        key={idx}
        className="font-mono text-[0.9em] px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    )
  );
}

function QuestionAccordion({ item, index }) {
  const [open, setOpen] = useState(index === 0);

  return (
    <div className="jg-panel overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full p-4 flex items-start gap-3 text-left cursor-pointer hover:bg-[var(--bg-surface)]/50 transition-colors"
      >
        <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent)] shrink-0 mt-0.5">
          Q{index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
            {item.question}
          </p>
          {item.skill && (
            <span className="inline-block mt-1 text-[10px] font-mono uppercase tracking-wider text-[var(--text-tertiary)]">
              Focus: {item.skill}
            </span>
          )}
        </div>
        <span className={`font-mono text-xs text-[var(--text-tertiary)] transition-transform ${open ? 'rotate-180 text-[var(--accent)]' : ''}`}>
          ▾
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-3 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] space-y-3">
          <div className="space-y-1">
            <span className="inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--info-bg)] border border-[var(--info-border)] text-[var(--info)]">
              Intention
            </span>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              {item.intention}
            </p>
          </div>
          <div className="space-y-1">
            <span className="inline-block text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--signal-bg)] border border-[var(--signal-border)] text-[var(--signal)]">
              Model Answer
            </span>
            <p className="text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
              {renderInlineCode(item.answer)}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AtsReportPage() {
  const { reportId } = useParams();
  const navigate = useNavigate();

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState('technical');
  const [toast, setToast] = useState('');

  // Cold Referral Email Studio state (live placeholder personalization)
  const [emailTab, setEmailTab] = useState('referral');
  const [recipientName, setRecipientName] = useState('');
  const [jobIdOverride, setJobIdOverride] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  useEffect(() => {
    setLoading(true);
    atsApi
      .getReport(reportId)
      .then((res) => {
        if (res.ok && res.data?.report) {
          setReport(res.data.report);
        } else {
          setError(res.error || 'Report not found or access denied.');
        }
      })
      .finally(() => setLoading(false));
  }, [reportId]);

  const handleExport = async () => {
    const res = await atsApi.exportReport(report.id, `job-grid-ats-${report.id}.md`);
    if (res.ok) notify(`Exported ${res.filename}`);
    else notify(res.error || 'Export failed.');
  };

  const handleSyncSkills = async () => {
    const res = await atsApi.optimizeProfile(report.title);
    if (res.ok) notify('Recommended keywords synced to your Profile!');
    else notify(res.error || 'Sync failed.');
  };

  const handleDelete = async () => {
    const res = await atsApi.deleteReport(report.id);
    if (res.ok) navigate('/ats', { replace: true });
    else notify(res.error || 'Could not delete report.');
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="py-20 text-center text-xs font-mono text-[var(--text-tertiary)]">
          Loading ATS &amp; interview report...
        </div>
      </DashboardLayout>
    );
  }

  if (error || !report) {
    return (
      <DashboardLayout>
        <div className="max-w-lg mx-auto jg-card p-8 text-center space-y-4 my-12">
          <StatusPill tone="danger">Unavailable</StatusPill>
          <h1 className="text-xl font-bold text-[var(--text-primary)]">{error || 'Report not found'}</h1>
          <Link to="/ats" className="jg-btn-primary text-xs">← Back to ATS Studio</Link>
        </div>
      </DashboardLayout>
    );
  }

  const emailTemplate = report.cold_emails?.[emailTab] || report.cold_emails?.referral || {
    label: 'Cold Referral Request',
    subject: `Referral ask — ${report.title}`,
    body: report.tailored_pitch || '',
    tip: '',
  };

  const firstNameClean = recipientName.trim() || '[First Name]';
  const personalizedBody = String(emailTemplate.body || '')
    .replaceAll('[First Name]', firstNameClean)
    .replaceAll('[Name]', firstNameClean)
    + (jobIdOverride.trim() ? `\n\nJob ID / Ref: ${jobIdOverride.trim()}` : '');

  const personalizedSubject = String(emailTemplate.subject || '')
    + (jobIdOverride.trim() ? ` [${jobIdOverride.trim()}]` : '');

  const wordCount = personalizedBody.trim().split(/\s+/).filter(Boolean).length;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(personalizedSubject)}&body=${encodeURIComponent(personalizedBody)}`;

  const copyText = async (text, label) => {
    await navigator.clipboard.writeText(text);
    notify(`${label} copied.`);
  };

  return (
    <DashboardLayout>
      {toast && (
        <div className="fixed bottom-6 right-4 sm:right-6 z-50 jg-card px-4 py-2.5 text-xs font-medium border-[var(--accent-border)] shadow-[var(--shadow-lg)]">
          {toast}
        </div>
      )}

      <div className="space-y-4">
        {/* Top Meta Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <Link to="/ats" className="text-xs font-mono text-[var(--accent)] hover:underline">
                ← ATS Studio
              </Link>
              <span className="text-[var(--text-tertiary)]">/</span>
              <span className="text-xs font-mono text-[var(--text-tertiary)]">Report #{report.id}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
              {report.title}
              {report.company && (
                <span className="font-editorial italic font-normal text-[var(--accent)] ml-2">
                  @ {report.company}
                </span>
              )}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleExport} className="jg-btn-secondary text-xs py-2 px-4">
              Export Prep Sheet (.md)
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold px-4 py-2 cursor-pointer"
            >
              Delete
            </button>
          </div>
        </div>

        {/* 3-Column Workspace (matches Resume-GenAI/Interview.jsx!) */}
        <div className="jg-card overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-[var(--shadow-md)]">
          {/* LEFT RAIL: Section Navigation */}
          <nav className="lg:col-span-3 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[var(--border-hairline)] flex flex-col justify-between gap-5 bg-[var(--bg-subtle)]/45">
            <div className="space-y-1.5">
              <p className="jg-label px-2.5">Sections</p>
              <div className="flex flex-wrap lg:flex-col gap-1.5">
                {SECTIONS.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => setActiveSection(sec.id)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold text-left transition-colors whitespace-nowrap cursor-pointer ${
                      activeSection === sec.id
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] border border-transparent'
                    }`}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hidden lg:block space-y-2 pt-4 border-t border-[var(--border-hairline)]">
              <button type="button" onClick={handleSyncSkills} className="jg-btn-primary w-full text-xs py-2.5">
                Sync Keywords to Profile
              </button>
              <p className="text-[11px] font-mono text-[var(--text-tertiary)] text-center">
                {report.used_resume_name ? `Parsed: ${report.used_resume_name}` : 'Profile context used'}
              </p>
            </div>
          </nav>

          {/* CENTER PANE: Dynamic Content */}
          <section className="lg:col-span-6 p-5 sm:p-7 space-y-5 lg:max-h-[75vh] lg:overflow-y-auto">
            {activeSection === 'technical' && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">Technical Questions</h2>
                  <span className="text-xs font-mono text-[var(--text-tertiary)]">
                    {report.technical_questions.length} tailored
                  </span>
                </div>
                <div className="space-y-3">
                  {report.technical_questions.map((item, idx) => (
                    <QuestionAccordion key={idx} item={item} index={idx} />
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'behavioral' && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">Behavioral Questions</h2>
                  <span className="text-xs font-mono text-[var(--text-tertiary)]">STAR format</span>
                </div>
                <div className="space-y-3">
                  {report.behavioral_questions.map((item, idx) => (
                    <QuestionAccordion key={idx} item={item} index={idx} />
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'roadmap' && (
              <div className="space-y-5">
                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">Preparation Roadmap</h2>
                  <span className="text-xs font-mono text-[var(--text-tertiary)]">
                    {report.preparation_plan.length}-day sprint
                  </span>
                </div>

                <div className="relative space-y-5 pl-7 before:content-[''] before:absolute before:left-2 before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-strong)]">
                  {report.preparation_plan.map((day) => (
                    <div key={day.day} className="relative jg-panel p-4 space-y-2.5">
                      <span className="absolute -left-[26px] top-4 w-3 h-3 rounded-full bg-[var(--bg-surface)] border-2 border-[var(--accent)]" />
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone="accent">Day {day.day}</StatusPill>
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">{day.focus}</h3>
                      </div>
                      <ul className="space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {(day.tasks || []).map((t, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="w-1 h-1 rounded-full bg-[var(--accent)] mt-2 shrink-0" />
                            <span>{t}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeSection === 'referral' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">Cold Referral Email Suite</h2>
                  <span className="text-xs font-mono text-[var(--text-tertiary)]">
                    {wordCount} words
                  </span>
                </div>

                {/* Template Switcher */}
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(report.cold_emails || {}).map(([key, tpl]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setEmailTab(key)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        emailTab === key
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                {/* Live personalization inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="jg-label">Recipient First Name</label>
                    <input
                      type="text"
                      className="jg-input py-1.5 text-xs"
                      placeholder="e.g. Priya"
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="jg-label">Job ID / Req # (Optional)</label>
                    <input
                      type="text"
                      className="jg-input py-1.5 text-xs"
                      placeholder="e.g. REQ-48219"
                      value={jobIdOverride}
                      onChange={(e) => setJobIdOverride(e.target.value)}
                    />
                  </div>
                </div>

                {emailTemplate.tip && (
                  <p className="text-xs text-[var(--text-secondary)] jg-panel px-3.5 py-2.5 leading-relaxed">
                    <strong className="text-[var(--accent)]">Tip:</strong> {emailTemplate.tip}
                  </p>
                )}

                <div className="jg-panel p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3 pb-2.5 border-b border-[var(--border-hairline)]">
                    <div className="min-w-0">
                      <span className="jg-label mb-0.5">Subject</span>
                      <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                        {personalizedSubject}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyText(personalizedSubject, 'Subject')}
                      className="text-xs font-mono text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>

                  <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed text-[var(--text-primary)]">
                    {personalizedBody}
                  </pre>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyText(personalizedBody, 'Email body')}
                    className="jg-btn-primary text-xs py-2 px-4"
                  >
                    Copy Email Body
                  </button>
                  <a href={mailtoHref} className="jg-btn-secondary text-xs py-2 px-4">
                    Open in Mail App ↗
                  </a>
                </div>
              </div>
            )}

            {activeSection === 'checklist' && (
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
                  <h2 className="text-lg font-bold text-[var(--text-primary)]">ATS Readiness Checklist</h2>
                  <span className="text-xs font-mono text-[var(--text-tertiary)]">
                    {report.ats_checklist.filter((c) => c.status === 'pass').length} / {report.ats_checklist.length} passing
                  </span>
                </div>

                <div className="space-y-2.5">
                  {report.ats_checklist.map((item, idx) => (
                    <div key={idx} className="jg-panel p-4 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">{item.label}</h3>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.detail}</p>
                      </div>
                      <StatusPill tone={item.status === 'pass' ? 'signal' : 'warn'}>
                        {item.status === 'pass' ? 'Pass' : 'Action'}
                      </StatusPill>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* RIGHT RAIL: Match Score Ring & Skill Gaps (by Severity) */}
          <aside className="lg:col-span-3 p-5 sm:p-6 border-t lg:border-t-0 lg:border-l border-[var(--border-hairline)] space-y-6 bg-[var(--bg-subtle)]/30">
            <ScoreRing score={report.match_score} />

            <div className="h-px bg-[var(--border-hairline)]" />

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="jg-label mb-0">Skill Gaps</span>
                <span className="text-[10px] font-mono text-[var(--text-tertiary)]">
                  {report.skill_gaps.length} flagged
                </span>
              </div>

              {report.skill_gaps.length === 0 ? (
                <p className="text-xs text-[var(--signal)] font-medium">
                  Zero critical skill gaps detected for this JD.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {report.skill_gaps.map((gap, idx) => (
                    <StatusPill
                      key={idx}
                      tone={SEVERITY_TONE[gap.severity] || 'warn'}
                    >
                      {gap.skill} · {gap.severity}
                    </StatusPill>
                  ))}
                </div>
              )}
            </div>

            <div className="h-px bg-[var(--border-hairline)]" />

            <div className="space-y-3">
              <span className="jg-label mb-0">Matched Keywords</span>
              <div className="flex flex-wrap gap-1.5">
                {report.matched_skills.length > 0 ? (
                  report.matched_skills.map((skill) => (
                    <StatusPill key={skill} tone="signal">{skill}</StatusPill>
                  ))
                ) : (
                  <p className="text-xs text-[var(--text-tertiary)]">
                    Upload a resume or add skills in Profile.
                  </p>
                )}
              </div>
            </div>

            <div className="lg:hidden pt-3 border-t border-[var(--border-hairline)]">
              <button type="button" onClick={handleSyncSkills} className="jg-btn-primary w-full text-xs py-2.5">
                Sync Keywords to Profile
              </button>
            </div>
          </aside>
        </div>
      </div>
    </DashboardLayout>
  );
}

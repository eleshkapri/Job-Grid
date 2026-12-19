import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../features/auth/AuthContext';
import { apiRequest } from '../services/api';
import StatusPill from './StatusPill';

export default function AiCoreSyncModal({ isOpen, onClose }) {
  const { isAuthenticated, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('match');
  const [statusData, setStatusData] = useState(null);

  const [targetJob, setTargetJob] = useState('Full Stack Engineer (React, Node.js)');
  const [targetCompany, setTargetCompany] = useState('Stripe');
  const [jobDescription, setJobDescription] = useState(
    'Experience with React, Node.js, TypeScript, SQLite/SQL, REST API security, and Git.'
  );
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [analysisError, setAnalysisError] = useState('');

  const [targetRole, setTargetRole] = useState('Full Stack Developer');
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeMsg, setOptimizeMsg] = useState({ tone: 'neutral', text: '' });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    apiRequest('/api/ai/status').then((res) => {
      if (res.ok && res.data) setStatusData(res.data);
    });
  }, [isOpen]);

  const handleAnalyze = async (e) => {
    e?.preventDefault();
    if (!targetJob.trim()) return;
    setAnalyzing(true);
    setAnalysisError('');
    setAnalysisResult(null);

    const res = await apiRequest('/api/ai/analyze-match', {
      method: 'POST',
      body: {
        job_title: targetJob.trim(),
        company: targetCompany.trim(),
        job_description: jobDescription.trim(),
      },
    });

    if (res.ok) {
      setAnalysisResult(res.data);
    } else if (res.status === 401) {
      setAnalysisError('Sign in to score matches against your real saved profile and skills.');
    } else {
      setAnalysisError(res.error || 'Could not complete ATS match analysis.');
    }
    setAnalyzing(false);
  };

  const handleOptimize = async () => {
    if (!isAuthenticated) {
      setOptimizeMsg({
        tone: 'warn',
        text: 'Please sign in first to synchronize optimizations into your SQLite profile.',
      });
      return;
    }
    setOptimizing(true);
    setOptimizeMsg({ tone: 'neutral', text: '' });
    const res = await apiRequest('/api/ai/optimize-profile', {
      method: 'POST',
      body: { targetRole: targetRole.trim() || 'Full Stack Developer' },
    });
    if (res.ok) {
      setOptimizeMsg({
        tone: 'signal',
        text: res.data?.message || 'Profile headline, summary, and skills saved to SQLite.',
      });
      if (updateUser && res.data?.headline) {
        updateUser({ headline: res.data.headline });
      }
    } else {
      setOptimizeMsg({ tone: 'danger', text: res.error || 'Optimization failed.' });
    }
    setOptimizing(false);
  };

  const copyPitch = async () => {
    if (!analysisResult?.tailoredPitch) return;
    await navigator.clipboard.writeText(analysisResult.tailoredPitch);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="jg-card w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-[var(--shadow-lg)] my-auto"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 bg-[var(--bg-subtle)]">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                  ATS Matcher & Live Diagnostics
                </h3>
                <StatusPill tone="signal" pulse>Operational</StatusPill>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-snug">
                Keyword overlap, profile optimizer, and live server telemetry
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>

          {/* Tabs */}
          <div className="px-4 sm:px-5 pt-2.5 border-b border-[var(--border-hairline)] flex gap-1 sm:gap-2 bg-[var(--bg-surface)]">
            {[
              { id: 'match', label: 'ATS Match Score', short: 'Match' },
              { id: 'optimize', label: 'Profile Optimizer', short: 'Optimize' },
              { id: 'diagnostics', label: 'Live Diagnostics', short: 'Diagnostics' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 sm:flex-none px-2.5 sm:px-3.5 py-2 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  activeTab === tab.id
                    ? 'border-[var(--accent)] text-[var(--accent)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="sm:hidden">{tab.short}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Body */}
          <div className="p-5 overflow-y-auto flex-1 space-y-4">
            {activeTab === 'match' && (
              <div className="space-y-4">
                <form onSubmit={handleAnalyze} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="jg-label">Target Job Title</label>
                      <input
                        type="text"
                        required
                        className="jg-input"
                        value={targetJob}
                        onChange={(e) => setTargetJob(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="jg-label">Company</label>
                      <input
                        type="text"
                        className="jg-input"
                        value={targetCompany}
                        onChange={(e) => setTargetCompany(e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="jg-label">Role Keywords / Description</label>
                    <textarea
                      rows={3}
                      className="jg-input resize-y"
                      value={jobDescription}
                      onChange={(e) => setJobDescription(e.target.value)}
                    />
                  </div>
                  <button type="submit" disabled={analyzing} className="jg-btn-primary w-full py-2.5">
                    {analyzing ? 'Analyzing against your profile...' : 'Run ATS Match Analysis'}
                  </button>
                </form>

                {analysisError && (
                  <div className="p-3 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] text-[var(--warn)] text-xs font-medium">
                    {analysisError}
                  </div>
                )}

                {analysisResult && (
                  <div className="jg-panel p-4 space-y-4 animate-jg-in">
                    <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-3">
                      <div>
                        <span className="jg-label mb-0.5">Match Score</span>
                        <div className="text-3xl font-bold font-mono text-[var(--text-primary)]">
                          {analysisResult.matchScore}%
                        </div>
                      </div>
                      <StatusPill tone={analysisResult.matchScore >= 75 ? 'signal' : 'warn'}>
                        {analysisResult.matchScore >= 75 ? 'Strong alignment' : 'Room to improve'}
                      </StatusPill>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <span className="jg-label">Matched Skills</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysisResult.matchedSkills || []).length > 0 ? (
                            analysisResult.matchedSkills.map((s) => (
                              <StatusPill key={s} tone="signal">{s}</StatusPill>
                            ))
                          ) : (
                            <span className="text-xs text-[var(--text-tertiary)]">None yet — add skills in Profile.</span>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="jg-label">Missing Keywords</span>
                        <div className="flex flex-wrap gap-1.5">
                          {(analysisResult.missingSkills || []).map((s) => (
                            <StatusPill key={s} tone="warn">+{s}</StatusPill>
                          ))}
                        </div>
                      </div>
                    </div>

                    {analysisResult.tailoredPitch && (
                      <div className="pt-2 border-t border-[var(--border-hairline)]">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="jg-label mb-0">Draft Intro Pitch</span>
                          <button
                            type="button"
                            onClick={copyPitch}
                            className="text-xs font-mono text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {copied ? 'Copied' : 'Copy pitch'}
                          </button>
                        </div>
                        <pre className="text-xs font-mono whitespace-pre-wrap leading-relaxed text-[var(--text-secondary)] bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-xl p-3">
                          {analysisResult.tailoredPitch}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'optimize' && (
              <div className="space-y-4">
                <div>
                  <label className="jg-label">Target Role</label>
                  <input
                    type="text"
                    className="jg-input"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder="e.g. Full Stack Engineer"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleOptimize}
                  disabled={optimizing}
                  className="jg-btn-primary w-full py-2.5"
                >
                  {optimizing ? 'Updating profile in SQLite...' : 'Sync Recommended Headline & Skills'}
                </button>
                {optimizeMsg.text && (
                  <div
                    className="p-3 rounded-xl border text-xs font-medium"
                    style={{
                      backgroundColor:
                        optimizeMsg.tone === 'signal'
                          ? 'var(--signal-bg)'
                          : optimizeMsg.tone === 'danger'
                            ? 'var(--danger-bg)'
                            : 'var(--warn-bg)',
                      borderColor:
                        optimizeMsg.tone === 'signal'
                          ? 'var(--signal-border)'
                          : optimizeMsg.tone === 'danger'
                            ? 'var(--danger-border)'
                            : 'var(--warn-border)',
                      color:
                        optimizeMsg.tone === 'signal'
                          ? 'var(--signal)'
                          : optimizeMsg.tone === 'danger'
                            ? 'var(--danger)'
                            : 'var(--warn)',
                    }}
                  >
                    {optimizeMsg.text}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'diagnostics' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="jg-panel p-3.5">
                    <div className="jg-label mb-1">DB Latency</div>
                    <div className="text-xl font-bold font-mono text-[var(--text-primary)]">
                      {statusData ? `${statusData.dbLatencyMs} ms` : '—'}
                    </div>
                  </div>
                  <div className="jg-panel p-3.5">
                    <div className="jg-label mb-1">Indexed Jobs</div>
                    <div className="text-xl font-bold font-mono text-[var(--text-primary)]">
                      {statusData ? statusData.liveIndexedJobs : '—'}
                    </div>
                  </div>
                  <div className="jg-panel p-3.5 col-span-2 sm:col-span-1">
                    <div className="jg-label mb-1">Tracked Apps</div>
                    <div className="text-xl font-bold font-mono text-[var(--text-primary)]">
                      {statusData ? statusData.totalApplications : '—'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] text-xs font-mono">
                  <div className="flex justify-between gap-4 px-4 py-2.5">
                    <span className="text-[var(--text-tertiary)]">Password Hashing</span>
                    <span className="text-[var(--text-primary)] font-medium">
                      {statusData?.passwordHashing || 'bcrypt (cost 12)'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 px-4 py-2.5">
                    <span className="text-[var(--text-tertiary)]">Session Auth</span>
                    <span className="text-[var(--text-primary)] font-medium text-right">
                      {statusData?.authStandard || 'HS256 JWT (HttpOnly Cookie / Bearer)'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 px-4 py-2.5">
                    <span className="text-[var(--text-tertiary)]">ATS Source Mode</span>
                    <span className="text-[var(--text-primary)] font-medium">
                      {statusData?.jobsSourceMode || 'live+curated'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4 px-4 py-2.5">
                    <span className="text-[var(--text-tertiary)]">Connected Portals</span>
                    <span className="text-[var(--text-primary)] font-medium text-right">
                      {(statusData?.atsParsers || []).join(', ') || 'Greenhouse, Lever, Ashby, Workable, LinkedIn, Naukri'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-tertiary)]">
            <Link
              to="/ats"
              onClick={onClose}
              className="text-[var(--accent)] font-semibold hover:underline"
            >
              Open Full 3-Column ATS &amp; Referral Studio →
            </Link>
            <button type="button" onClick={onClose} className="jg-btn-secondary py-1.5 px-3.5 text-xs">
              Close
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

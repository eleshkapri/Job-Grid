import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '../../../layouts/DashboardLayout';
import StatusPill from '../../../components/StatusPill';

export function ExtensionGuidePage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto jg-card p-6 sm:p-10 space-y-6 my-4">
        <div className="space-y-2 border-b border-[var(--border-hairline)] pb-6">
          <StatusPill tone="accent">Chrome Manifest V3</StatusPill>
          <h1 className="font-editorial text-4xl text-[var(--text-primary)]">
            Job Grid Assist Extension
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Load the unpacked extension locally to autofill LinkedIn Easy Apply and Naukri forms directly from your profile.
          </p>
        </div>

        <ol className="space-y-4">
          {[
            {
              step: '01',
              title: 'Open Chrome Extensions',
              desc: 'Navigate to chrome://extensions in Chrome and toggle Developer mode in the upper right.',
            },
            {
              step: '02',
              title: 'Load the unpacked extension directory',
              desc: 'Click Load unpacked and select d:\\auto apply\\Extension from this repository.',
            },
            {
              step: '03',
              title: 'Sign in & autofill in your own session',
              desc: 'Tokens are kept in chrome.storage.session and revoked via SHA-256 blacklist on sign-out. Third-party portal passwords are never requested.',
            },
          ].map((item) => (
            <li key={item.step} className="jg-panel p-4 flex gap-4">
              <span className="font-mono text-xs font-semibold text-[var(--accent)] pt-0.5">{item.step}</span>
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[var(--text-primary)]">{item.title}</h2>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{item.desc}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap justify-between gap-3 pt-4 border-t border-[var(--border-hairline)]">
          <Link to="/jobs" className="jg-btn-secondary text-xs">← Back to Jobs</Link>
          <Link to="/profile" className="jg-btn-primary text-xs">Update Master Profile →</Link>
        </div>
      </div>
    </DashboardLayout>
  );
}

export function TermsPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto jg-card p-6 sm:p-10 space-y-5 my-4">
        <span className="jg-label text-[var(--accent)]">Legal</span>
        <h1 className="font-editorial text-4xl text-[var(--text-primary)]">Terms of Service</h1>
        <div className="space-y-4 text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-hairline)] pt-5">
          <p>Job Grid aggregates public job feeds and provides a client-side form assistant. You remain responsible for reviewing every application before submitting on external portals.</p>
          <p>Do not store misleading details or attempt unauthorized access to other user accounts. All mutations are verified server-side for account ownership.</p>
        </div>
        <Link to="/" className="jg-btn-secondary text-xs">← Return Home</Link>
      </div>
    </DashboardLayout>
  );
}

export function PrivacyPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto jg-card p-6 sm:p-10 space-y-5 my-4">
        <span className="jg-label text-[var(--accent)]">Privacy</span>
        <h1 className="font-editorial text-4xl text-[var(--text-primary)]">Privacy Policy</h1>
        <div className="space-y-4 text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-hairline)] pt-5">
          <p>Job Grid never asks for or stores your LinkedIn or Naukri passwords. Browser autofill runs strictly inside your own authenticated session.</p>
          <p>Uploaded resumes are stored privately under your account and never exposed on public URLs. Only you can download or delete your saved documents and applications.</p>
          <p>When you sign out, your active session is invalidated immediately.</p>
        </div>
        <Link to="/" className="jg-btn-secondary text-xs">← Back to Home</Link>
      </div>
    </DashboardLayout>
  );
}

export function ContactPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const [submitted, setSubmitted] = useState(false);

  return (
    <DashboardLayout>
      <div className="max-w-2xl mx-auto jg-card p-6 sm:p-10 space-y-5 my-4">
        <span className="jg-label text-[var(--accent)]">Support</span>
        <h1 className="font-editorial text-4xl text-[var(--text-primary)]">Contact &amp; Feedback</h1>

        {submitted ? (
          <div className="jg-panel p-6 text-center space-y-3">
            <StatusPill tone="signal">Recorded locally</StatusPill>
            <p className="text-sm text-[var(--text-secondary)]">
              Demo notice: this local build does not dispatch outbound emails. Please open an issue on GitHub for bug reports.
            </p>
            <button type="button" onClick={() => setSubmitted(false)} className="jg-btn-secondary text-xs">
              Reset Form
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmitted(true);
            }}
            className="space-y-4 border-t border-[var(--border-hairline)] pt-5"
          >
            <div>
              <label className="jg-label">Name</label>
              <input required className="jg-input" placeholder="Your name" />
            </div>
            <div>
              <label className="jg-label">Email</label>
              <input required type="email" className="jg-input" placeholder="you@example.com" />
            </div>
            <div>
              <label className="jg-label">Message</label>
              <textarea required rows={4} className="jg-input" placeholder="How can we help?" />
            </div>
            <button type="submit" className="jg-btn-primary w-full py-2.5">
              Send Message
            </button>
          </form>
        )}
      </div>
    </DashboardLayout>
  );
}

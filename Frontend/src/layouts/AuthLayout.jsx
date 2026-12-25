import { Link } from 'react-router-dom';
import ThemeToggle from '../components/ThemeToggle';

const TRUST_POINTS = [
  'Your LinkedIn and Naukri passwords are never requested or stored',
  'Encrypted HttpOnly sessions keep your workspace private',
  'Instant sign-out revokes active sessions immediately',
  'Uploaded resumes stay private and accessible only to you',
];

export default function AuthLayout({ children, heading, subheading }) {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Editorial Trust Panel (Desktop) */}
      <aside className="hidden lg:flex lg:col-span-5 flex-col justify-between p-12 border-r border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-bold text-xs">
              JG
            </span>
            <span className="font-semibold text-base tracking-tight">Job Grid</span>
          </Link>
          <ThemeToggle compact />
        </div>

        <div className="space-y-6 max-w-md">
          <span className="jg-label text-[var(--accent)]">Security-First Workspace</span>
          <h1 className="font-editorial text-5xl leading-[1.05] text-[var(--text-primary)]">
            {heading || 'Apply once. Stay in full control.'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
            {subheading ||
              'Job Grid keeps your candidate data, resume vault, and application pipeline scoped strictly to your account inside an embedded SQLite database.'}
          </p>

          <ul className="space-y-3 pt-4 border-t border-[var(--border-hairline)]">
            {TRUST_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)] mt-1.5 shrink-0" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex items-center justify-between text-xs font-mono text-[var(--text-tertiary)]">
          <span>Private Candidate Workspace</span>
          <Link to="/privacy" className="hover:text-[var(--accent)] transition-colors">
            Privacy Policy →
          </Link>
        </div>
      </aside>

      {/* Right Form Stage */}
      <main className="lg:col-span-7 flex flex-col justify-center items-center p-5 sm:p-10 relative">
        <div className="w-full max-w-md flex lg:hidden items-center justify-between mb-6">
          <Link to="/" className="inline-flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-bold text-xs">
              JG
            </span>
            <span className="font-semibold text-sm">Job Grid</span>
          </Link>
          <ThemeToggle compact />
        </div>

        <div className="w-full max-w-md jg-card p-6 sm:p-8 shadow-[var(--shadow-md)] animate-jg-in">
          {children}
        </div>
      </main>
    </div>
  );
}

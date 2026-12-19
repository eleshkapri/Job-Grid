import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ThemeToggle from './ThemeToggle';
import { apiRequest } from '../services/api';

const FOOTER_COLUMNS = [
  {
    heading: 'Platform',
    links: [
      { label: 'Live Job Feed', to: '/jobs' },
      { label: 'ATS & Referral Studio', to: '/ats' },
      { label: 'Workspace Dashboard', to: '/dashboard' },
      { label: 'Pipeline Tracker', to: '/applications' },
      { label: 'Private Resume Vault', to: '/profile' },
    ],
  },
  {
    heading: 'Tools',
    links: [
      { label: 'Chrome MV3 Extension', to: '/extension' },
      { label: 'Interactive Demo', to: '/#how-it-works' },
      { label: 'Contact Support', to: '/contact' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy Policy', to: '/privacy' },
      { label: 'Terms of Service', to: '/terms' },
      { label: 'Trust & Safety', to: '/privacy' },
    ],
  },
];

export default function Footer() {
  const [status, setStatus] = useState({ label: 'Checking API...', tone: 'idle', latencyMs: null });

  useEffect(() => {
    let active = true;
    const started = performance.now();
    apiRequest('/api/health').then((res) => {
      if (!active) return;
      if (res.ok) {
        const ms = Math.max(1, Math.round(performance.now() - started));
        setStatus({ label: 'All systems normal', tone: 'ok', latencyMs: ms });
      } else {
        setStatus({ label: 'API unreachable', tone: 'warn', latencyMs: null });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const dotColor =
    status.tone === 'ok'
      ? 'var(--signal)'
      : status.tone === 'warn'
        ? 'var(--warn)'
        : 'var(--text-tertiary)';

  return (
    <footer className="relative z-10 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] mt-auto overflow-hidden">
      {/* Subtle top hairline shimmer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 5%, var(--accent-border) 50%, transparent 95%)',
        }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 sm:pt-16 pb-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-12">
          {/* Brand & Live System Status Column */}
          <div className="md:col-span-5 space-y-5">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-bold text-xs tracking-tight group-hover:scale-105 transition-transform">
                JG
              </span>
              <span className="font-semibold text-[16px] tracking-tight text-[var(--text-primary)]">
                Job Grid
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-tertiary)]">
                v2.6
              </span>
            </Link>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-sm">
              One master candidate profile. Discover live ATS openings, autofill locally with Chrome MV3, run ATS gap audits, and manage your pipeline inside a hardened SQLite workspace.
            </p>

            {/* Live Status Pill + Single-line GitHub Repository Pill */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <div
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[11px] font-mono text-[var(--text-primary)] whitespace-nowrap"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  {status.tone === 'ok' && (
                    <span
                      className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60"
                      style={{ backgroundColor: dotColor }}
                    />
                  )}
                  <span
                    className="relative inline-flex h-2 w-2 rounded-full"
                    style={{ backgroundColor: dotColor }}
                  />
                </span>
                <span>{status.label}</span>
              </div>

              <a
                href="https://github.com/eleshkapri/Job-Grid"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.166 6.839 9.489.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.462-1.11-1.462-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.294 2.747-1.025 2.747-1.025.546 1.379.203 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.161 22 16.416 22 12c0-5.523-4.477-10-10-10z" />
                </svg>
                <span>eleshkapri/Job-Grid</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </div>

          {/* 3 Clean Functional Columns (Dev-SaaS Minimalism) */}
          <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8">
            {FOOTER_COLUMNS.map((col) => (
              <div key={col.heading}>
                <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--text-primary)] mb-4">
                  {col.heading}
                </h3>
                <ul className="space-y-2.5 text-sm">
                  {col.links.map((item) => (
                    <li key={item.label}>
                      <Link
                        to={item.to}
                        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        {item.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Utility Meta Bar (Copyright + Stack + Theme Switcher) */}
        <div className="mt-12 pt-6 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-[var(--text-tertiary)]">
            <span>© {new Date().getFullYear()} Job Grid</span>
            <span aria-hidden="true">·</span>
            <span>React 18 · Express 5 · SQLite WAL · MV3</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span>Zero third-party passwords</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="text-[11px] font-mono text-[var(--text-tertiary)]">Theme</span>
            <ThemeToggle compact />
          </div>
        </div>
      </div>
    </footer>
  );
}

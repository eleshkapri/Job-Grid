import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import StatusPill from './StatusPill';

const SLIDES = [
  {
    index: '01',
    tag: 'Chrome MV3 Autofill',
    shortTag: 'Autofill',
    title: 'One-click form injection',
    caption:
      'Content scripts detect LinkedIn Easy Apply and Naukri modals, bypassing React native setters to populate your verified profile safely inside your own browser session.',
    metrics: [
      { label: 'Target', value: 'LinkedIn · Naukri' },
      { label: 'Storage', value: 'Session Storage' },
      { label: 'Credentials', value: 'Zero stored' },
    ],
    desktopHeader: 'linkedin.com/jobs/easy-apply',
    desktopTitle: 'Senior Frontend Engineer · Easy Apply',
    desktopBadge: 'Detected',
    rows: [
      { key: 'Candidate', val: 'Master Profile · Synced', ok: true },
      { key: 'Resume', val: 'UUID Vault (Magic-Byte Verified PDF)', ok: true },
      { key: 'Skills', val: 'React, Node.js, SQLite, REST API', ok: true },
    ],
    mobileLabel: 'Extension Popup',
    mobileTitle: 'Ready to fill',
    mobileSub: '3 fields mapped · review before submit',
  },
  {
    index: '02',
    tag: 'Public ATS Aggregator',
    shortTag: 'ATS Sync',
    title: 'Multi-board discovery engine',
    caption:
      'Aggregates public postings directly from Greenhouse, Lever, Ashby, and Workable with 6-second timeouts, URL scheme sanitization, and deduplication cached in memory.',
    metrics: [
      { label: 'Boards', value: '4 Live + 2 Launch' },
      { label: 'Timeout', value: '6s AbortSignal' },
      { label: 'Cache TTL', value: '5 min' },
    ],
    desktopHeader: 'jobgrid.app/jobs?remoteOnly=true',
    desktopTitle: 'Live ATS Stream · Deduplicated',
    desktopBadge: 'Synced',
    rows: [
      { key: 'Stripe', val: 'Frontend Engineer · Greenhouse', ok: true },
      { key: 'Linear', val: 'React Developer · Ashby (Remote)', ok: true },
      { key: 'Spotify', val: 'Software Engineer I · Lever', ok: true },
    ],
    mobileLabel: 'Mobile Filter Dock',
    mobileTitle: 'Remote Only · On',
    mobileSub: 'Filtered by saved location',
  },
  {
    index: '03',
    tag: 'Hardened SQLite Pipeline',
    shortTag: 'Pipeline',
    title: 'Real-time tracking & CSV export',
    caption:
      'Every submission persists with parameterized SQLite queries in WAL mode, ownership checks per user, JWT revocation on sign-out, and formula-safe CSV export.',
    metrics: [
      { label: 'Database', value: 'SQLite WAL' },
      { label: 'Hashing', value: 'bcrypt (cost 12)' },
      { label: 'Export', value: 'Formula-safe CSV' },
    ],
    desktopHeader: 'jobgrid.app/applications',
    desktopTitle: 'Application Tracker · Owner-Scoped',
    desktopBadge: 'Verified',
    rows: [
      { key: 'Applied → Interview', val: 'PATCH /api/applications/:id', ok: true },
      { key: 'Cross-user probe', val: 'Blocked with HTTP 403 Forbidden', ok: true },
      { key: 'CSV formula cell', val: "Prefix neutralized ('=CMD|...)", ok: true },
    ],
    mobileLabel: 'Pipeline Summary',
    mobileTitle: 'Zero page reload',
    mobileSub: 'Inline status & notes sync live',
  },
];

export default function DemoShowcase() {
  const [active, setActive] = useState(0);
  const [autoplay, setAutoplay] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!autoplay) return undefined;
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setActive((curr) => (curr + 1) % SLIDES.length);
          return 0;
        }
        return prev + 1.4;
      });
    }, 65);
    return () => clearInterval(timer);
  }, [autoplay]);

  const jumpTo = (idx) => {
    setActive((idx + SLIDES.length) % SLIDES.length);
    setProgress(0);
  };

  const slide = SLIDES[active];

  return (
    <div className="rounded-[2rem] border border-[var(--border-hairline)] bg-[var(--bg-frame)] p-4 sm:p-6 lg:p-8 shadow-[var(--shadow-md)] relative overflow-hidden">
      {/* Studio Top Bar (Reel 2 Framing) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
            Full Stack
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
            MV3 Extension
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
            SQLite WAL
          </span>
        </div>

        <StatusPill tone="signal" pulse={autoplay}>
          DESKTOP + MOBILE BUILD
        </StatusPill>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoplay((prev) => !prev)}
            className="h-8 px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] font-mono font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            {autoplay ? '|| AUTOPLAY' : '▶ PAUSE'}
          </button>
          <button
            type="button"
            onClick={() => jumpTo(active - 1)}
            aria-label="Previous slide"
            className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => jumpTo(active + 1)}
            aria-label="Next slide"
            className="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
          >
            →
          </button>
        </div>
      </div>

      {/* Main Synced Studio Stage */}
      <AnimatePresence mode="wait">
        <motion.div
          key={slide.index}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center"
        >
          {/* Left Copy & Outlined Index */}
          <div className="lg:col-span-5 space-y-4 relative">
            <div className="flex items-end gap-3">
              <span
                className="font-mono text-5xl sm:text-6xl font-semibold leading-none select-none opacity-25 text-[var(--text-primary)]"
              >
                {slide.index}
              </span>
              <span className="jg-label mb-1.5 text-[var(--accent)]">{slide.tag}</span>
            </div>

            <h3 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-tight">
              {slide.title}
            </h3>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              {slide.caption}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
              {slide.metrics.map((m) => (
                <div key={m.label} className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-2.5">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-tertiary)]">
                    {m.label}
                  </div>
                  <div className="text-xs font-semibold text-[var(--text-primary)] mt-1 break-words">
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Synchronized Desktop + Mobile Preview Mockups */}
          <div className="lg:col-span-7 relative flex flex-col sm:flex-row items-stretch sm:items-end gap-4">
            {/* Desktop Window Mockup */}
            <div className="flex-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[var(--shadow-lg)] overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                </div>
                <span className="text-[10px] font-mono text-[var(--text-tertiary)] truncate max-w-[190px]">
                  {slide.desktopHeader}
                </span>
                <span className="w-4" />
              </div>

              <div className="p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
                  <span className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                    {slide.desktopTitle}
                  </span>
                  <StatusPill tone="signal">{slide.desktopBadge}</StatusPill>
                </div>

                <div className="space-y-2">
                  {slide.rows.map((row) => (
                    <div
                      key={row.key}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs"
                    >
                      <span className="text-[var(--text-secondary)] font-medium">{row.key}</span>
                      <span className="font-mono text-[11px] text-[var(--text-primary)] truncate">
                        {row.val}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Companion Mobile Frame */}
            <div className="sm:w-44 shrink-0 rounded-[1.75rem] bg-[var(--bg-surface)] border-2 border-[var(--border-strong)] shadow-[var(--shadow-lg)] p-3 flex flex-col justify-between gap-3">
              <div className="w-12 h-1 rounded-full bg-[var(--border-strong)] mx-auto" />
              <div className="space-y-2 py-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent)]">
                  {slide.mobileLabel}
                </span>
                <div className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                  {slide.mobileTitle}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] leading-snug">
                  {slide.mobileSub}
                </div>
              </div>
              <div className="h-7 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[10px] font-semibold flex items-center justify-center">
                Sync Active · {slide.index}
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Bottom Slide Switcher with Progress Track */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-6 pt-5 border-t border-[var(--border-hairline)]">
        {SLIDES.map((item, idx) => (
          <button
            key={item.index}
            type="button"
            onClick={() => jumpTo(idx)}
            className={`relative overflow-hidden text-left rounded-xl p-3 border transition-colors cursor-pointer ${
              idx === active
                ? 'bg-[var(--bg-surface)] border-[var(--accent-border)]'
                : 'bg-transparent border-[var(--border-hairline)] hover:bg-[var(--bg-surface)]/60'
            }`}
          >
            {idx === active && (
              <div
                className="absolute bottom-0 left-0 h-0.5 bg-[var(--accent)] transition-all duration-75"
                style={{ width: `${progress}%` }}
              />
            )}
            <div className="flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2">
              <span className={`font-mono text-xs font-semibold ${idx === active ? 'text-[var(--accent)]' : 'text-[var(--text-tertiary)]'}`}>
                {item.index}
              </span>
              <span className={`text-xs font-semibold ${idx === active ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
                <span className="sm:hidden">{item.shortTag}</span>
                <span className="hidden sm:inline">{item.tag}</span>
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

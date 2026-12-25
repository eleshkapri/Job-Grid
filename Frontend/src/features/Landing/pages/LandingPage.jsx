import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import Navbar from '../../../components/Navbar';
import Footer from '../../../components/Footer';
import SmoothScroll from '../../../components/3d/SmoothScroll';
import SpotlightBackground from '../../../components/3d/SpotlightBackground';
import HeroScene from '../../../components/3d/HeroScene';
import TiltCard from '../../../components/3d/TiltCard';
import DemoShowcase from '../../../components/DemoShowcase';
import StatusPill from '../../../components/StatusPill';
import { landingApi } from '../landing.api';

const ATS_CONNECTORS = [
  { name: 'Greenhouse', mode: 'API' },
  { name: 'Lever', mode: 'API' },
  { name: 'Ashby', mode: 'API' },
  { name: 'Workable', mode: 'API' },
  { name: 'LinkedIn', mode: 'MV3' },
  { name: 'Naukri', mode: 'MV3' },
];

const TRUST_PILLARS = [
  { num: '01', title: 'Zero Portal Passwords', desc: 'Autofill runs inside your own authenticated browser session — we never ask for LinkedIn or Naukri passwords.' },
  { num: '02', title: 'Private Resume Vault', desc: 'Uploaded resumes are checked for genuine file headers and stored privately with strict account ownership.' },
  { num: '03', title: 'Protected Sessions', desc: 'Encrypted cookies, automatic rate limiting, and instant sign-out keep your applications strictly yours.' },
];

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

export default function LandingPage() {
  const [stats, setStats] = useState({ totalUsers: 0, totalApplications: 0, platforms: 6 });
  const [previewJobs, setPreviewJobs] = useState([]);
  const [roleQuery, setRoleQuery] = useState('');
  const [locQuery, setLocQuery] = useState('');

  const navigate = useNavigate();

  useEffect(() => {
    landingApi.getStats().then((res) => {
      if (res.ok && res.data) setStats(res.data);
    });
    landingApi.getPreviewJobs().then((res) => {
      if (res.ok && Array.isArray(res.data)) setPreviewJobs(res.data.slice(0, 3));
    });
  }, []);

  const handleHeroSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (roleQuery.trim()) params.set('search', roleQuery.trim());
    if (locQuery.trim()) params.set('location', locQuery.trim());
    const qs = params.toString();
    navigate(qs ? `/jobs?${qs}` : '/jobs');
  };

  return (
    <SmoothScroll>
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] relative overflow-x-hidden">
        <SpotlightBackground />
        <Navbar />

        <main className="flex-1 relative z-10 w-full">
          {/* =================================================================
              3-COLUMN MODULAR BENTO HERO (Reel 3 Pattern 2 + Reel 4 60-30-10)
              ================================================================= */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-12 sm:pb-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
              {/* Bento Col 1: Headline + Inline Search Bar + Pill CTAs */}
              <motion.div
                initial="hidden"
                animate="visible"
                variants={fadeUp}
                className="lg:col-span-5 jg-card p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-[var(--shadow-md)]"
              >
                <div className="space-y-4">
                  <StatusPill tone="accent" pulse>
                    One Profile · Autofill · ATS Prep
                  </StatusPill>

                  <h1 className="text-3xl sm:text-5xl font-bold leading-[1.06] text-[var(--text-primary)]">
                    Apply everywhere,{' '}
                    <span className="font-editorial italic font-normal text-[1.12em] text-[var(--accent)]">
                      without
                    </span>{' '}
                    the repetition.
                  </h1>

                  <p className="text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed">
                    Build one master candidate profile. Discover live ATS openings, autofill LinkedIn &amp; Naukri forms locally, and manage every interview stage in a security-hardened workspace.
                  </p>
                </div>

                {/* Integrated Search Box */}
                <div className="space-y-3.5">
                  <form
                    onSubmit={handleHeroSearch}
                    className="jg-panel p-2.5 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={roleQuery}
                        onChange={(e) => setRoleQuery(e.target.value)}
                        placeholder="Role (e.g. React, Backend)"
                        aria-label="Search role"
                        className="jg-input py-2 px-3 text-xs sm:text-sm"
                      />
                      <input
                        type="text"
                        value={locQuery}
                        onChange={(e) => setLocQuery(e.target.value)}
                        placeholder="City or Remote"
                        aria-label="Preferred location"
                        className="jg-input py-2 px-3 text-xs sm:text-sm"
                      />
                    </div>
                    <button type="submit" className="jg-btn-primary w-full py-2.5 px-4 text-xs sm:text-sm">
                      Find Live Jobs →
                    </button>
                  </form>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Link to="/signup" className="jg-btn-secondary text-xs sm:text-sm py-2 px-4">
                      Get Started Free
                    </Link>
                    <a href="#how-it-works" className="jg-btn-ghost text-xs sm:text-sm py-2 px-3">
                      Interactive Demo ↓
                    </a>
                  </div>
                </div>
              </motion.div>

              {/* Bento Col 2: Interactive 3D Core Card */}
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                className="lg:col-span-4 rounded-[1.25rem] border border-[var(--border-hairline)] bg-[var(--bg-frame)] relative overflow-hidden min-h-[310px] sm:min-h-[380px] flex flex-col justify-between p-4 shadow-[var(--shadow-md)]"
                style={{
                  backgroundImage:
                    'radial-gradient(circle at 50% 48%, var(--accent-soft) 0%, transparent 62%)',
                }}
              >
                <div className="flex items-center justify-between gap-2 relative z-10">
                  <StatusPill tone="signal" pulse>Live Core</StatusPill>
                  <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-tertiary)] backdrop-blur-md">
                    Drag to orbit
                  </span>
                </div>

                <div className="absolute inset-0 flex items-center justify-center">
                  <HeroScene />
                </div>

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] font-mono text-[var(--text-secondary)] bg-[var(--bg-elevated)] backdrop-blur-md border border-[var(--border-hairline)] rounded-full px-3.5 py-1.5">
                  <span className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />API
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--info)]" />Sync
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--warn)]" />MV3
                    </span>
                  </span>
                  <span className="text-[var(--accent)] font-semibold">6 ATS Nodes</span>
                </div>
              </motion.div>

              {/* Bento Col 3: 3 Live SQLite Micro-Tiles */}
              <motion.div
                initial="hidden"
                animate="visible"
                variants={fadeUp}
                className="lg:col-span-3 flex flex-col gap-4"
              >
                {/* Live DB Stats Tile */}
                <div className="jg-card p-5 flex-1 flex flex-col justify-between">
                  <span className="jg-label">Live SQLite Metrics</span>
                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <div className="text-2xl sm:text-3xl font-bold font-mono text-[var(--text-primary)] leading-none">
                        {stats.totalUsers.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-1">Candidates</div>
                    </div>
                    <div>
                      <div className="text-2xl sm:text-3xl font-bold font-mono text-[var(--accent)] leading-none">
                        {stats.totalApplications.toLocaleString()}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)] mt-1">Tracked Apps</div>
                    </div>
                  </div>
                </div>

                {/* ATS Connectors Matrix Tile */}
                <div className="jg-card p-5 flex-1">
                  <div className="flex items-center justify-between mb-3">
                    <span className="jg-label mb-0">Connected Boards</span>
                    <span className="text-[10px] font-mono text-[var(--signal)] font-semibold">
                      {stats.platforms} active
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ATS_CONNECTORS.map((c) => (
                      <span
                        key={c.name}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />
                        {c.name}
                      </span>
                    ))}
                  </div>
                </div>

                {/* ATS Studio Quick-Launch Tile */}
                <Link
                  to="/ats"
                  className="jg-card jg-card-hover p-5 text-left flex items-center justify-between gap-3 group border-[var(--accent-border)] bg-[var(--accent-soft)]"
                >
                  <div className="min-w-0">
                    <span className="jg-label text-[var(--accent)] mb-1">Resume-GenAI Style</span>
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      Open ATS &amp; Referral Studio
                    </div>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shrink-0 group-hover:translate-x-0.5 transition-transform">
                    ↗
                  </span>
                </Link>
              </motion.div>
            </div>
          </section>

          {/* =================================================================
              FEATURED LIVE ROLES STRIP (Real /api/jobs preview)
              ================================================================= */}
          {previewJobs.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 sm:pb-16">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
                <div>
                  <span className="jg-label text-[var(--accent)]">Live Feed Snapshot</span>
                  <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
                    Fresh openings ready for autofill
                  </h2>
                </div>
                <Link to="/jobs" className="jg-btn-secondary text-xs py-2 px-4">
                  Explore all postings →
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {previewJobs.map((job) => (
                  <TiltCard key={job.id} maxTilt={6} className="h-full">
                    <Link
                      to={`/jobs?search=${encodeURIComponent(job.company || '')}`}
                      className="jg-card jg-card-hover p-5 h-full flex flex-col justify-between gap-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-center font-bold text-sm text-[var(--text-primary)] shrink-0">
                          {(job.company || 'C').charAt(0).toUpperCase()}
                        </div>
                        <StatusPill tone="neutral">{job.source}</StatusPill>
                      </div>

                      <div>
                        <h3 className="text-base font-bold text-[var(--text-primary)] leading-snug line-clamp-1">
                          {job.title}
                        </h3>
                        <p className="text-xs font-medium text-[var(--accent)] mt-0.5">{job.company}</p>
                      </div>

                      <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span className="truncate">{job.location}</span>
                        <span className="font-mono text-[11px] shrink-0 ml-2">{job.type}</span>
                      </div>
                    </Link>
                  </TiltCard>
                ))}
              </div>
            </section>
          )}

          {/* =================================================================
              INTERACTIVE DEMO SHOWCASE (Reel 2 Synced Desktop + Mobile Frame)
              ================================================================= */}
          <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="max-w-2xl mb-8">
              <span className="jg-label text-[var(--accent)]">Interactive Product Preview</span>
              <h2 className="font-editorial text-4xl sm:text-5xl text-[var(--text-primary)] leading-[1.08] mt-1">
                Three layers working in <em className="italic font-normal">sync</em>.
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] mt-3 leading-relaxed">
                From the Chrome MV3 extension in your browser to the Express 5 security layer and SQLite WAL database on disk.
              </p>
            </div>

            <DemoShowcase />
          </section>

          {/* =================================================================
              EDITORIAL ARCHITECTURE & FEATURES MATRIX
              ================================================================= */}
          <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {[
                {
                  index: '01',
                  title: 'Private Master Profile & Vault',
                  body: 'Save skills, experience, location preferences, and a magic-byte verified PDF/DOCX resume once. Files are UUID-stored and downloaded strictly through authenticated ownership checks.',
                  meta: 'POST /api/profile/resume',
                },
                {
                  index: '02',
                  title: 'Multi-ATS Discovery Engine',
                  body: 'Parallel fetching from Greenhouse, Lever, Ashby, and Workable with AbortSignal timeouts, URL scheme checks, and deduplication—plus one-click LinkedIn & Naukri search launches.',
                  meta: 'GET /api/jobs',
                },
                {
                  index: '03',
                  title: 'Owner-Scoped Pipeline & CSV',
                  body: 'Move applications across Applied, Reviewing, Interview, Offer, and Rejected states with instant SQLite persistence and spreadsheet formula-safe CSV exports.',
                  meta: 'GET /api/applications/export',
                },
              ].map((item) => (
                <div key={item.index} className="jg-card jg-card-hover p-6 sm:p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <span className="font-mono text-xs font-semibold text-[var(--accent)]">
                      {item.index} / ARCHITECTURE
                    </span>
                    <h3 className="text-xl font-bold text-[var(--text-primary)] leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                  <div className="pt-4 border-t border-[var(--border-hairline)] font-mono text-[11px] text-[var(--text-tertiary)]">
                    {item.meta}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* User-facing Privacy & Trust Strip (no public operator telemetry) */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
            <div className="jg-card p-6 sm:p-10 space-y-8">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[var(--border-hairline)] pb-6">
                <div className="space-y-2 max-w-2xl">
                  <StatusPill tone="signal">Private by Design</StatusPill>
                  <h2 className="font-editorial text-3xl sm:text-5xl text-[var(--text-primary)] leading-[1.06]">
                    Your career data stays <em className="italic font-normal">strictly</em> yours.
                  </h2>
                </div>
                <Link to="/privacy" className="jg-btn-secondary text-xs sm:text-sm shrink-0">
                  Privacy &amp; Safety →
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {TRUST_PILLARS.map((p) => (
                  <div key={p.num} className="jg-panel p-5 space-y-2">
                    <span className="font-mono text-xs font-semibold text-[var(--accent)]">{p.num}</span>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">{p.title}</h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{p.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Final CTA Banner — dark-safe obsidian-emerald card in dark mode, forest pine in light mode */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20">
            <div
              className="relative overflow-hidden rounded-[2rem] border p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 shadow-[var(--shadow-lg)]"
              style={{
                background: 'var(--cta-bg)',
                borderColor: 'var(--cta-border)',
                color: 'var(--cta-ink)',
              }}
            >
              {/* Subtle top-edge glow & right radial accent (zero harsh neon) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full blur-3xl opacity-70"
                style={{ background: 'radial-gradient(circle, var(--cta-glow), transparent 70%)' }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 top-0 h-px"
                style={{ background: 'linear-gradient(90deg, transparent, var(--cta-border), transparent)' }}
              />

              <div className="relative z-10 space-y-3 max-w-xl">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-current/20 bg-white/5 px-3 py-1 text-[11px] font-mono uppercase tracking-wider opacity-90">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--cta-primary-bg)' }} />
                  Ready to Launch
                </span>
                <h2 className="font-editorial text-3xl sm:text-5xl leading-[1.06]">
                  Ready to run your job search from one <em className="italic font-normal">clean</em> grid?
                </h2>
                <p className="text-sm sm:text-[15px] leading-relaxed" style={{ color: 'var(--cta-sub)' }}>
                  Create your private workspace in seconds — encrypted sessions, local SQLite storage, and zero third-party passwords ever requested.
                </p>
              </div>

              <div className="relative z-10 flex flex-wrap gap-3 shrink-0">
                <Link
                  to="/signup"
                  style={{
                    backgroundColor: 'var(--cta-primary-bg)',
                    color: 'var(--cta-primary-ink)',
                  }}
                  className="inline-flex items-center justify-center rounded-full font-semibold text-sm px-6 py-3 shadow-sm hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  Create Free Account →
                </Link>
                <Link
                  to="/jobs"
                  style={{
                    borderColor: 'var(--cta-secondary-border)',
                    color: 'var(--cta-secondary-ink)',
                  }}
                  className="inline-flex items-center justify-center rounded-full border bg-white/[0.04] font-semibold text-sm px-6 py-3 hover:bg-white/10 transition-colors whitespace-nowrap"
                >
                  Browse Jobs
                </Link>
              </div>
            </div>
          </section>
        </main>

        <Footer />
      </div>
    </SmoothScroll>
  );
}

import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useAuth } from '../features/Auth/hooks/useAuth';
import ThemeToggle from './ThemeToggle';

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [visible, setVisible] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState('');

  const lastScrollY = useRef(0);
  const dropdownRef = useRef(null);
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      if (y < 90 || mobileOpen || menuOpen) {
        setVisible(true);
      } else if (y > lastScrollY.current && y > 120) {
        setVisible(false);
      } else if (y < lastScrollY.current) {
        setVisible(true);
      }
      lastScrollY.current = y;

      if (location.pathname === '/') {
        const featuresEl = document.getElementById('features');
        const demoEl = document.getElementById('how-it-works');
        const probe = y + 220;
        if (featuresEl && probe >= featuresEl.offsetTop) setActiveSection('features');
        else if (demoEl && probe >= demoEl.offsetTop) setActiveSection('how-it-works');
        else setActiveSection('');
      } else {
        setActiveSection('');
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname, mobileOpen, menuOpen]);

  useEffect(() => {
    const onDocClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleNavClick = (e, path) => {
    setMobileOpen(false);
    if (!path.includes('#')) return;
    e.preventDefault();
    const id = path.split('#')[1];
    const scrollTarget = () => {
      const el = document.getElementById(id);
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 92;
        window.scrollTo({ top: y, behavior: 'smooth' });
        setActiveSection(id);
      }
    };
    if (location.pathname !== '/') {
      navigate('/');
      setTimeout(scrollTarget, 180);
    } else {
      scrollTarget();
    }
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    setMobileOpen(false);
    await logout();
    navigate('/login');
  };

  const links = isAuthenticated
    ? [
        { name: 'Dashboard', path: '/dashboard' },
        { name: 'Jobs', path: '/jobs', live: true },
        { name: 'ATS Studio', path: '/ats' },
        { name: 'Tracker', path: '/applications' },
      ]
    : [
        { name: 'How It Works', path: '/#how-it-works', sectionId: 'how-it-works' },
        { name: 'Jobs', path: '/jobs' },
        { name: 'ATS Studio', path: '/ats' },
        { name: 'Extension', path: '/extension' },
      ];

  const isActive = (link) => {
    if (link.sectionId) return location.pathname === '/' && activeSection === link.sectionId;
    if (link.path === '/ats') return location.pathname === '/ats' || location.pathname.startsWith('/ats/');
    return location.pathname === link.path;
  };

  return (
    <>
      <motion.header
        initial={{ y: 0 }}
        animate={{ y: visible ? 0 : -110 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className={`sticky top-0 z-40 w-full transition-all duration-300 ${
          scrolled ? 'pt-2.5 pb-2' : 'pt-4 pb-2'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <nav
            className={`rounded-full border px-3 sm:px-4 h-14 flex items-center justify-between transition-all duration-300 backdrop-blur-xl ${
              scrolled
                ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] shadow-[var(--shadow-md)]'
                : 'bg-[var(--bg-elevated)] border-[var(--border-hairline)] shadow-[var(--shadow-sm)]'
            }`}
          >
            {/* Brand Mark */}
            <Link to="/" className="flex items-center gap-2.5 pl-1 shrink-0 group">
              <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center font-bold text-xs tracking-tight shadow-sm group-hover:scale-105 transition-transform">
                JG
              </span>
              <span className="font-semibold text-[15px] tracking-tight text-[var(--text-primary)]">
                Job Grid
              </span>
            </Link>

            {/* Centered Segmented Pill Links */}
            <div className="hidden lg:flex items-center gap-0.5 rounded-full bg-[var(--bg-subtle)] p-1 border border-[var(--border-hairline)]">
              {links.map((link) => {
                const active = isActive(link);
                return (
                  <Link
                    key={link.name}
                    to={link.path}
                    onClick={(e) => handleNavClick(e, link.path)}
                    className={`relative px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors flex items-center gap-1.5 ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="jg-nav-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{link.name}</span>
                    {link.live && (
                      <span className="relative z-10 w-1.5 h-1.5 rounded-full bg-[var(--signal)]" aria-hidden="true" />
                    )}
                  </Link>
                );
              })}
            </div>

            {/* Right Controls */}
            <div className="hidden md:flex items-center gap-2">
              <ThemeToggle />

              {isAuthenticated ? (
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    className="inline-flex items-center gap-2 h-9 pl-1.5 pr-3 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] text-[11px] font-bold flex items-center justify-center">
                      {(user?.name || 'U').charAt(0).toUpperCase()}
                    </span>
                    <span className="text-xs font-medium text-[var(--text-primary)] max-w-[96px] truncate">
                      {(user?.name || 'Account').split(' ')[0]}
                    </span>
                  </button>

                  <AnimatePresence>
                    {menuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.97 }}
                        transition={{ duration: 0.14 }}
                        className="absolute right-0 mt-2 w-56 jg-card p-1.5 shadow-[var(--shadow-lg)] z-50"
                      >
                        <div className="px-3 py-2 border-b border-[var(--border-hairline)]">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">{user?.name}</p>
                          <p className="text-[11px] text-[var(--text-tertiary)] truncate font-mono">{user?.email}</p>
                        </div>
                        <div className="py-1">
                          <Link
                            to="/profile"
                            onClick={() => setMenuOpen(false)}
                            className="block px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                          >
                            Profile & Resume Vault
                          </Link>
                          <Link
                            to="/dashboard"
                            onClick={() => setMenuOpen(false)}
                            className="block px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                          >
                            Workspace Overview
                          </Link>
                          <Link
                            to="/extension"
                            onClick={() => setMenuOpen(false)}
                            className="block px-3 py-2 rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                          >
                            Extension Setup Guide
                          </Link>
                        </div>
                        <div className="pt-1 border-t border-[var(--border-hairline)]">
                          <button
                            type="button"
                            onClick={handleSignOut}
                            className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                          >
                            Sign out
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <Link to="/login" className="jg-btn-ghost text-xs py-2 px-3">
                    Sign in
                  </Link>
                  <Link to="/signup" className="jg-btn-primary text-xs py-2 px-4">
                    Get Started
                  </Link>
                </div>
              )}
            </div>

            {/* Mobile Triggers */}
            <div className="flex md:hidden items-center gap-1.5">
              <ThemeToggle compact />
              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-label="Toggle navigation menu"
                className="w-9 h-9 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  {mobileOpen ? (
                    <path d="M18 6 6 18M6 6l12 12" />
                  ) : (
                    <path d="M4 7h16M4 12h16M4 17h16" />
                  )}
                </svg>
              </button>
            </div>
          </nav>

          {/* Mobile Drawer */}
          <AnimatePresence>
            {mobileOpen && (
              <motion.div
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.18 }}
                className="md:hidden mt-2 jg-card p-3 shadow-[var(--shadow-lg)] space-y-1"
              >
                {links.map((link) => (
                  <Link
                    key={link.name}
                    to={link.path}
                    onClick={(e) => handleNavClick(e, link.path)}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      isActive(link)
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{link.name}</span>
                    {link.live && <span className="w-1.5 h-1.5 rounded-full bg-[var(--signal)]" />}
                  </Link>
                ))}
                <div className="pt-2 mt-1 border-t border-[var(--border-hairline)]">
                  {isAuthenticated ? (
                    <div className="space-y-1">
                      <Link
                        to="/profile"
                        onClick={() => setMobileOpen(false)}
                        className="block px-3.5 py-2.5 rounded-xl text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                      >
                        Profile & Resume Vault
                      </Link>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-medium text-[var(--danger)] hover:bg-[var(--danger-bg)] cursor-pointer"
                      >
                        Sign out
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Link to="/login" onClick={() => setMobileOpen(false)} className="jg-btn-secondary py-2 text-xs">
                        Sign in
                      </Link>
                      <Link to="/signup" onClick={() => setMobileOpen(false)} className="jg-btn-primary py-2 text-xs">
                        Get Started
                      </Link>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.header>
    </>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ThemeToggle from '../../../components/ThemeToggle';
import { useAuth } from '../../Auth/hooks/useAuth';
import { adminApi } from '../admin.api';

export default function AdminLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { updateUser } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await adminApi.login(email.trim(), password);
      if (!res.ok) {
        setError(res.error || 'Invalid administrator credentials.');
        return;
      }
      updateUser(res.data.user);
      navigate('/admin', { replace: true });
    } catch {
      setError('Invalid administrator credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between p-6">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <span className="inline-flex items-center gap-2 text-xs font-mono text-[var(--text-tertiary)]">
          <span className="w-2 h-2 rounded-full bg-[var(--warn)]" />
          RESTRICTED OPERATOR CONSOLE
        </span>
        <ThemeToggle compact />
      </div>

      <div className="w-full max-w-md mx-auto jg-card p-7 sm:p-9 shadow-[var(--shadow-lg)] space-y-6">
        <div className="space-y-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent)]">
            Job Grid · Internal Operations
          </span>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Administrator Sign In</h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Private access to security telemetry, probe logs, and account moderation. Regular candidate accounts are denied access.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="jg-label">Admin Email</label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
              className="jg-input"
              placeholder="admin@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="jg-label">Password</label>
            <div className="relative">
              <input
                id="admin-password"
                type={showPass ? 'text' : 'password'}
                required
                autoComplete="current-password"
                className="jg-input pr-16"
                placeholder="Enter admin password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPass((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                {showPass ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <button type="submit" disabled={loading} className="jg-btn-primary w-full py-3">
            {loading ? 'Verifying credentials...' : 'Enter Admin Console'}
          </button>
        </form>

        <div className="pt-4 border-t border-[var(--border-hairline)] flex items-center justify-between text-xs font-mono text-[var(--text-tertiary)]">
          <span>Rate-limited · Audited</span>
          <Link to="/" className="hover:text-[var(--text-primary)] transition-colors">
            ← Public Site
          </Link>
        </div>
      </div>

      <p className="text-center text-[11px] font-mono text-[var(--text-tertiary)]">
        Job Grid Operations · Unauthorized access attempts are logged.
      </p>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import AuthLayout from '../../../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';

function getSafeRedirect(nextParam) {
  if (!nextParam || typeof nextParam !== 'string') return '/dashboard';
  if (!nextParam.startsWith('/') || nextParam.startsWith('//') || nextParam.includes('\\')) {
    return '/dashboard';
  }
  return nextParam;
}

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await login(email.trim(), password);
      if (res?.error) {
        setError(res.error);
      } else {
        navigate(getSafeRedirect(searchParams.get('next')), { replace: true });
      }
    } catch {
      setError('Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      heading={
        <>
          Welcome <em className="italic font-normal">back</em>.
        </>
      }
      subheading="Sign in to access your private resume vault, live job feeds, and owner-scoped application pipeline."
    >
      <div className="mb-6">
        <span className="jg-label text-[var(--accent)]">Candidate Access</span>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mt-1">Sign in to Job Grid</h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Protected by HttpOnly sessions and rate-limited auth.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-medium"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="jg-label">Email Address</label>
          <input
            id="login-email"
            type="email"
            required
            autoComplete="email"
            className="jg-input"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="login-password" className="jg-label">Password</label>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              className="jg-input pr-16"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[var(--text-tertiary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        <button type="submit" disabled={loading} className="jg-btn-primary w-full py-3 mt-2">
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
        New to Job Grid?{' '}
        <Link to="/signup" className="font-semibold text-[var(--accent)] hover:underline">
          Create a free account
        </Link>
      </p>
    </AuthLayout>
  );
}

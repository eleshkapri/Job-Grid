import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../../../layouts/AuthLayout';
import { useAuth } from '../hooks/useAuth';

export default function SignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { signup } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include a letter and a number.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await signup(name.trim(), email.trim(), password);
      if (res?.error) {
        setError(res.error);
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch {
      setError('Unable to create account right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      heading={
        <>
          One profile, <em className="italic font-normal">every</em> portal.
        </>
      }
      subheading="Store your master candidate record and resume once inside a hardened SQLite workspace ready for instant Chrome autofill."
    >
      <div className="mb-6">
        <span className="jg-label text-[var(--accent)]">New Account</span>
        <h2 className="text-2xl font-bold text-[var(--text-primary)] mt-1">Create your workspace</h2>
        <p className="text-xs text-[var(--text-secondary)] mt-1">
          Min 8 characters with at least one letter and one number.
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
          <label htmlFor="signup-name" className="jg-label">Full Name</label>
          <input
            id="signup-name"
            type="text"
            required
            autoComplete="name"
            className="jg-input"
            placeholder="Elesh Kapri"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="signup-email" className="jg-label">Email Address</label>
          <input
            id="signup-email"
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
          <label htmlFor="signup-password" className="jg-label">Password</label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? 'text' : 'password'}
              required
              minLength={8}
              autoComplete="new-password"
              className="jg-input pr-16"
              placeholder="At least 8 chars + number"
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

        <div>
          <label htmlFor="signup-confirm" className="jg-label">Confirm Password</label>
          <input
            id="signup-confirm"
            type={showPassword ? 'text' : 'password'}
            required
            minLength={8}
            autoComplete="new-password"
            className="jg-input"
            placeholder="Repeat password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>

        <button type="submit" disabled={loading} className="jg-btn-primary w-full py-3 mt-2">
          {loading ? 'Creating workspace...' : 'Create account'}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-[var(--accent)] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}

import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../Auth/hooks/useAuth';

export default function AdminRoute({ children }) {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)] font-mono text-xs">
        Verifying administrator privileges...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  if (user?.role !== 'admin') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] p-6">
        <div className="jg-card max-w-md w-full p-8 text-center space-y-4">
          <p className="font-mono text-xs uppercase tracking-wider text-[var(--danger)]">403 Forbidden</p>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">Administrator Access Required</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            This console is restricted to platform operators. Your current account does not have administrator permissions.
          </p>
          <div className="flex justify-center gap-2 pt-2">
            <Link to="/dashboard" className="jg-btn-secondary text-xs">Back to Dashboard</Link>
            <Link to="/admin/login" className="jg-btn-primary text-xs">Admin Sign In</Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

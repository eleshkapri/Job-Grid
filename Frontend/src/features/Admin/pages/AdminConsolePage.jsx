import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import StatusPill from '../../../components/StatusPill';
import ThemeToggle from '../../../components/ThemeToggle';
import { useDebouncedValue } from '../../../hooks/useDebouncedValue';
import { useAuth } from '../../Auth/hooks/useAuth';
import { adminApi } from '../admin.api';

const BASELINE_CATEGORIES = [
  'Environment files',
  'Git & CI metadata',
  'WordPress & CMS',
  'Encoded & traversal paths',
  'Encoded SQLi / XSS probes',
  'Prompt injection blocked',
  'Prompt leak prevented',
  'Script & backdoor candidates',
  'Cloud & SSH credentials',
  'CSRF / Origin violations',
  'CORS rejections',
  'Failed authentication attempts',
  'Failed admin logins',
  'Auth rate limit blocks',
];

function formatUptime(sec = 0) {
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${sec % 60}s`;
  return `${sec}s`;
}

export default function AdminConsolePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState('security');
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebouncedValue(userSearch, 250);
  const [loading, setLoading] = useState(true);
  const [backingUp, setBackingUp] = useState(false);
  const [toast, setToast] = useState('');

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    const [ovRes, uRes] = await Promise.all([
      adminApi.getOverview(),
      adminApi.listUsers(debouncedUserSearch),
    ]);
    if (ovRes.ok && ovRes.data) setOverview(ovRes.data);
    if (uRes.ok && Array.isArray(uRes.data?.users)) setUsers(uRes.data.users);
    setLoading(false);
  }, [debouncedUserSearch]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleUser = async (targetUser) => {
    const nextActive = targetUser.is_active === 0;
    const prevUsers = users;
    setUsers((prev) =>
      prev.map((u) => (u.id === targetUser.id ? { ...u, is_active: nextActive ? 1 : 0 } : u))
    );
    const res = await adminApi.setUserActive(targetUser.id, nextActive);
    if (!res.ok) {
      setUsers(prevUsers);
      notify(res.error || 'Could not update user status.');
      return;
    }
    notify(`${targetUser.email} ${nextActive ? 'reactivated' : 'suspended'}.`);
    adminApi.getOverview().then((r) => {
      if (r.ok && r.data) setOverview(r.data);
    });
  };

  const handleRunBackup = async () => {
    if (backingUp) return;
    setBackingUp(true);
    const res = await adminApi.createBackup();
    setBackingUp(false);
    if (!res.ok) {
      notify(res.error || 'Backup failed.');
      return;
    }
    notify(res.data?.backup?.filename ? `Backup created: ${res.data.backup.filename}` : 'Backup complete.');
    adminApi.getOverview().then((r) => {
      if (r.ok && r.data) setOverview(r.data);
    });
  };

  const handleSignOut = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const stats = overview?.stats || {};
  const architecture = overview?.architecture || {};
  const metrics = overview?.metrics || {};
  const circuitBreakers = overview?.circuitBreakers || [];
  const backups = overview?.backups || [];
  const sec = overview?.security || {};
  const recordedMap = new Map();
  for (const row of sec.snapshot?.categories || []) {
    recordedMap.set(row.category, row.count);
  }
  const mergedCategories = Array.from(
    new Set([...(sec.snapshot?.categories || []).map((c) => c.category), ...BASELINE_CATEGORIES])
  )
    .map((category) => ({ category, count: recordedMap.get(category) || 0 }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
  const maxCount = Math.max(...mergedCategories.map((c) => c.count), 1);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 jg-card px-4 py-2.5 text-xs font-medium border-[var(--accent-border)] shadow-[var(--shadow-lg)]">
          {toast}
        </div>
      )}

      {/* Restricted Operator Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-8 h-8 rounded-full bg-[var(--accent)] text-[var(--accent-ink)] font-bold text-xs flex items-center justify-center shrink-0">
              JG
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm truncate">Admin Console</span>
                <StatusPill tone="warn">Private</StatusPill>
              </div>
              <p className="text-[11px] font-mono text-[var(--text-tertiary)] truncate">
                {user?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ThemeToggle compact />
            <Link to="/" className="jg-btn-secondary text-xs py-1.5 px-3.5">
              Public Site ↗
            </Link>
            <button type="button" onClick={handleSignOut} className="jg-btn-ghost text-xs py-1.5 px-3 text-[var(--danger)]">
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Console Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
          <div className="flex flex-wrap gap-1.5 p-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {[
              { id: 'security', label: 'Security Audit' },
              { id: 'overview', label: 'System Overview' },
              { id: 'users', label: 'Users & Access' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button type="button" onClick={loadData} className="jg-btn-secondary text-xs py-1.5 px-3.5">
            Refresh Telemetry
          </button>
        </div>

        {/* TAB 1: PRIVATE SECURITY AUDIT (Moved off public site!) */}
        {tab === 'security' && (
          <article className="space-y-10 max-w-5xl">
            <header className="space-y-3">
              <StatusPill tone="signal" pulse>
                Operator Only · Zero Public Exposure
              </StatusPill>
              <h1 className="font-editorial text-4xl sm:text-5xl text-[var(--text-primary)] leading-[1.06]">
                Security Posture <em className="italic font-normal">&amp;</em> Traffic Snapshot
              </h1>
              <p className="text-sm text-[var(--text-secondary)] max-w-2xl leading-relaxed">
                Live probe, CSRF, CORS, and authentication alert telemetry captured in SQLite using salted SHA-256 IP hashes only. This data is strictly restricted to authenticated administrators.
              </p>
            </header>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="jg-card p-5">
                <span className="jg-label">Recorded Events</span>
                <div className="text-3xl font-bold font-mono mt-1">
                  {loading ? '—' : (sec.snapshot?.totalEvents || 0).toLocaleString()}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Blocked probes &amp; auth alerts</p>
              </div>
              <div className="jg-card p-5">
                <span className="jg-label">Last 24 Hours</span>
                <div className="text-3xl font-bold font-mono mt-1">
                  {loading ? '—' : (sec.snapshot?.last24hEvents || 0).toLocaleString()}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Rolling telemetry window</p>
              </div>
              <div className="jg-card p-5">
                <span className="jg-label">Enforced Controls</span>
                <div className="text-3xl font-bold font-mono text-[var(--accent)] mt-1">
                  {sec.controls?.length || 9}
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">Verified by automated test suite</p>
              </div>
            </div>

            <section className="space-y-4">
              <h2 className="font-editorial text-3xl text-[var(--text-primary)]">
                Where probes concentrated
              </h2>
              <div className="jg-card overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] font-mono uppercase tracking-wider text-[var(--text-secondary)]">
                      <th className="py-3 px-5">Category</th>
                      <th className="py-3 px-5 hidden sm:table-cell">Distribution</th>
                      <th className="py-3 px-5 text-right">Events</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                    {mergedCategories.map((row) => {
                      const pct = row.count > 0 ? Math.max(4, Math.round((row.count / maxCount) * 100)) : 0;
                      return (
                        <tr key={row.category} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                          <td className="py-3 px-5 font-medium">{row.category}</td>
                          <td className="py-3 px-5 hidden sm:table-cell w-48">
                            <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--accent)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-5 text-right font-mono font-semibold">
                            {row.count.toLocaleString()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {Array.isArray(sec.snapshot?.recent) && sec.snapshot.recent.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base font-bold">Recent Blocked Events (Anonymized)</h2>
                <div className="jg-card overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono">
                    <thead>
                      <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] uppercase">
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4">Method</th>
                        <th className="py-2.5 px-4">Status</th>
                        <th className="py-2.5 px-4 text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-hairline)]">
                      {sec.snapshot.recent.map((evt) => (
                        <tr key={evt.id}>
                          <td className="py-2.5 px-4 font-sans font-medium text-[var(--text-primary)]">{evt.category}</td>
                          <td className="py-2.5 px-4 text-[var(--text-secondary)]">{evt.method}</td>
                          <td className="py-2.5 px-4"><StatusPill tone="warn">{evt.status_code}</StatusPill></td>
                          <td className="py-2.5 px-4 text-right text-[var(--text-tertiary)]">{evt.created_at}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="space-y-4">
              <h2 className="font-editorial text-3xl text-[var(--text-primary)]">
                Nine active defense controls
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {(sec.controls || []).map((ctrl) => (
                  <div key={ctrl.id} className="jg-card p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--accent)]">{ctrl.id}.</span>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                        {ctrl.layer}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold">{ctrl.title}</h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{ctrl.detail}</p>
                  </div>
                ))}
              </div>
            </section>
          </article>
        )}

        {/* TAB 2: SYSTEM OVERVIEW */}
        {tab === 'overview' && (
          <section className="space-y-6">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Users', value: stats.totalUsers ?? '—', sub: `${stats.activeUsers ?? 0} active` },
                { label: 'Suspended', value: stats.suspendedUsers ?? '—', sub: 'Blocked from auth' },
                { label: 'Applications', value: stats.totalApplications ?? '—', sub: 'Tracked in SQLite' },
                { label: 'ATS Reports', value: stats.totalReports ?? '—', sub: 'Generated & saved' },
              ].map((card) => (
                <div key={card.label} className="jg-card p-5 space-y-1.5">
                  <span className="jg-label mb-0">{card.label}</span>
                  <div className="text-3xl font-bold font-mono">{card.value}</div>
                  <p className="text-xs text-[var(--text-secondary)]">{card.sub}</p>
                </div>
              ))}
            </div>

            <div className="jg-card divide-y divide-[var(--border-hairline)] text-sm font-mono">
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">SQLite Query Latency</span>
                <span>{stats.dbLatencyMs ?? '—'} ms</span>
              </div>
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">Indexed Jobs</span>
                <span>{stats.liveIndexedJobs ?? '—'} ({stats.jobsSourceMode || 'live+curated'})</span>
              </div>
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">API Process Uptime</span>
                <span>{formatUptime(stats.uptimeSec)}</span>
              </div>
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">Password Hashing</span>
                <span>{stats.passwordHashing || 'Argon2id (Node 24 native)'}</span>
              </div>
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">Session Revocation</span>
                <span>HS256 JWT (iss/aud/jti) + SHA-256 SQLite blacklist</span>
              </div>
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">API Latency (p50 / p95 / p99)</span>
                <span>{metrics.p50Ms ?? 0}ms / {metrics.p95Ms ?? 0}ms / {metrics.p99Ms ?? 0}ms</span>
              </div>
              <div className="flex justify-between px-5 py-3.5">
                <span className="text-[var(--text-secondary)]">Error Rate (5xx)</span>
                <span>{metrics.errorRatePct ?? 0}% ({metrics.errorCount ?? 0} / {metrics.totalRequests ?? 0})</span>
              </div>
            </div>

            {/* ATS Circuit Breakers */}
            <div className="jg-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold">Upstream ATS Circuit Breakers</h2>
                <span className="text-[11px] font-mono text-[var(--text-tertiary)]">Threshold: 3 fails · 60s cooldown</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(circuitBreakers.length > 0
                  ? circuitBreakers
                  : ['greenhouse', 'lever', 'ashby', 'workable'].map((provider) => ({
                      provider,
                      state: 'closed',
                      failures: 0,
                    }))
                ).map((cb) => (
                  <div key={cb.provider} className="jg-panel p-3 flex items-center justify-between gap-2">
                    <span className="capitalize text-xs font-semibold">{cb.provider}</span>
                    <StatusPill tone={cb.state === 'closed' ? 'signal' : cb.state === 'half-open' ? 'warn' : 'danger'}>
                      {cb.state}
                    </StatusPill>
                  </div>
                ))}
              </div>
            </div>

            {/* Platform Stack & Adapters */}
            <div className="jg-card divide-y divide-[var(--border-hairline)] text-xs font-mono">
              <div className="px-5 py-3 bg-[var(--bg-subtle)] text-[var(--text-secondary)] uppercase tracking-wider font-semibold">
                Platform Architecture &amp; Adapters (Live Runtime Status)
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">Cache Adapter (Redis)</span>
                <span>{architecture.cache?.backend || 'memory-redis-compatible'}</span>
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">Database Engine</span>
                <span>
                  {architecture.database?.activeEngine || 'sqlite-wal'} (Postgres/pgvector schema ready)
                </span>
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">WebSockets (/ws)</span>
                <span>
                  {architecture.websocket?.protocol || 'RFC-6455'} · {architecture.websocket?.activeConnections ?? 0} active
                </span>
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">MCP Server</span>
                <span>{architecture.mcp?.entry || 'Backend/mcp/server.js'} ({architecture.mcp?.tools ?? 4} tools, stdio)</span>
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">Service Mode / Cluster</span>
                <span>{stats.serviceMode || 'all'} (cluster.js + Nginx + K8s manifests)</span>
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">ATS Eval Benchmark (F1)</span>
                <span>
                  {architecture.finetune ? `${(architecture.finetune.f1 * 100).toFixed(1)}% (P=${(architecture.finetune.precision * 100).toFixed(0)}%, R=${(architecture.finetune.recall * 100).toFixed(0)}%)` : '—'}
                </span>
              </div>
              <div className="flex justify-between px-5 py-3 gap-4">
                <span className="text-[var(--text-secondary)]">AI Prompt Guard (Dual-Stage)</span>
                <span>
                  {architecture.promptGuard?.systemPromptsClean !== false
                    ? 'Active (input + output filter · zero prompt secrets)'
                    : 'Attention required'}
                </span>
              </div>
            </div>

            {/* Online SQLite Backups */}
            <div className="jg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold">Online SQLite Backups</h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Atomic WAL-safe snapshots via better-sqlite3 db.backup() (retains latest 7).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunBackup}
                  disabled={backingUp}
                  className="jg-btn-secondary text-xs py-1.5 px-4"
                >
                  {backingUp ? 'Creating snapshot…' : 'Run Backup Now'}
                </button>
              </div>
              {backups.length === 0 ? (
                <p className="text-xs font-mono text-[var(--text-tertiary)]">
                  No snapshots created yet. Trigger one above or run <code>npm run backup</code> in Backend/.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] text-xs font-mono">
                  {backups.map((b) => (
                    <div key={b.filename} className="flex items-center justify-between py-2.5 gap-3">
                      <span className="truncate">{b.filename}</span>
                      <span className="text-[var(--text-tertiary)] shrink-0">
                        {(b.sizeBytes / 1024).toFixed(1)} KB · {b.createdAt.split('T')[0]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 3: USERS & ACCESS MODERATION */}
        {tab === 'users' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">Registered Accounts</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Suspending an account immediately rejects its active cookies and Bearer tokens with HTTP 403.
                </p>
              </div>
              <input
                type="text"
                className="jg-input sm:w-64 py-1.5 text-xs rounded-full"
                placeholder="Search name or email..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>

            <div className="jg-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[11px] font-mono uppercase text-[var(--text-secondary)]">
                    <th className="py-3 px-5">Account</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Apps / Reports</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {users.map((u) => {
                    const isSelf = Number(u.id) === Number(user?.id);
                    const isActive = u.is_active !== 0;
                    return (
                      <tr key={u.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold">{u.name}</div>
                          <div className="text-xs font-mono text-[var(--text-tertiary)]">{u.email}</div>
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusPill tone={u.role === 'admin' ? 'accent' : 'neutral'}>
                            {u.role}
                          </StatusPill>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-[var(--text-secondary)]">
                          {u.application_count} apps · {u.report_count} reports
                        </td>
                        <td className="py-3.5 px-4">
                          <StatusPill tone={isActive ? 'signal' : 'danger'}>
                            {isActive ? 'Active' : 'Suspended'}
                          </StatusPill>
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          {isSelf ? (
                            <span className="text-xs font-mono text-[var(--text-tertiary)]">Current admin</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleUser(u)}
                              className={
                                isActive
                                  ? 'rounded-full border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)] text-xs font-semibold px-3 py-1 cursor-pointer'
                                  : 'jg-btn-secondary text-xs py-1 px-3'
                              }
                            >
                              {isActive ? 'Suspend' : 'Reactivate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

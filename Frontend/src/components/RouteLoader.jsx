export default function RouteLoader() {
  return (
    <div
      className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center gap-3 px-4"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="w-10 h-10 rounded-full border-2 border-[var(--border-hairline)] border-t-[var(--accent)] animate-spin" />
      <span className="text-xs font-mono text-[var(--text-tertiary)]">Loading workspace…</span>
    </div>
  );
}

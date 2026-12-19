const TONE_MAP = {
  neutral: {
    bg: 'var(--bg-subtle)',
    text: 'var(--text-secondary)',
    border: 'var(--border-hairline)',
    dot: 'var(--text-tertiary)',
  },
  signal: {
    bg: 'var(--signal-bg)',
    text: 'var(--signal)',
    border: 'var(--signal-border)',
    dot: 'var(--signal)',
  },
  accent: {
    bg: 'var(--accent-soft)',
    text: 'var(--accent)',
    border: 'var(--accent-border)',
    dot: 'var(--accent)',
  },
  warn: {
    bg: 'var(--warn-bg)',
    text: 'var(--warn)',
    border: 'var(--warn-border)',
    dot: 'var(--warn)',
  },
  danger: {
    bg: 'var(--danger-bg)',
    text: 'var(--danger)',
    border: 'var(--danger-border)',
    dot: 'var(--danger)',
  },
  info: {
    bg: 'var(--info-bg)',
    text: 'var(--info)',
    border: 'var(--info-border)',
    dot: 'var(--info)',
  },
};

export default function StatusPill({ children, tone = 'neutral', pulse = false, className = '' }) {
  const palette = TONE_MAP[tone] || TONE_MAP.neutral;

  return (
    <span
      style={{
        backgroundColor: palette.bg,
        color: palette.text,
        borderColor: palette.border,
      }}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tracking-tight whitespace-nowrap ${className}`}
    >
      <span className="relative flex h-1.5 w-1.5 shrink-0">
        {pulse && (
          <span
            style={{ backgroundColor: palette.dot }}
            className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-70"
          />
        )}
        <span
          style={{ backgroundColor: palette.dot }}
          className="relative inline-flex h-1.5 w-1.5 rounded-full"
        />
      </span>
      {children}
    </span>
  );
}

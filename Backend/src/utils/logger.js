const REDACTED_KEY_RE = /(password|passphrase|secret|token|authorization|cookie|set-cookie|apikey|api_key|jwt)/i;

function redactValue(value, depth = 0) {
  if (depth > 5) return '[truncated]';
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactValue(item, depth + 1));
  }
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (REDACTED_KEY_RE.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactValue(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

export function formatStructuredLog(level, msg, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: String(msg || ''),
    ...redactValue(meta),
  };
  return JSON.stringify(entry);
}

export const logger = {
  info(msg, meta = {}) {
    if (process.env.NODE_ENV === 'test') return;
    console.log(formatStructuredLog('info', msg, meta));
  },
  warn(msg, meta = {}) {
    if (process.env.NODE_ENV === 'test') return;
    console.warn(formatStructuredLog('warn', msg, meta));
  },
  error(msg, meta = {}) {
    if (process.env.NODE_ENV === 'test') return;
    console.error(formatStructuredLog('error', msg, meta));
  },
};

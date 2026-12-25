import { SecurityEventModel } from '../models/securityEvent.model.js';

const SECURITY_CONTROLS = [
  {
    id: '01',
    title: 'Server-side schema validation',
    layer: 'Validators',
    detail: 'Every POST, PUT, and PATCH payload is strictly checked server-side for types, lengths, URL schemes, email syntax, and status allowlists.',
  },
  {
    id: '02',
    title: 'Magic-byte resume verification',
    layer: 'Upload Vault',
    detail: 'Resumes are buffered in memory, verified against real PDF, OLE2 DOC, or OOXML DOCX magic bytes, stored privately with UUID names, and never exposed via static URLs.',
  },
  {
    id: '03',
    title: 'Timing-safe auth & bcrypt (cost 12)',
    layer: 'Identity',
    detail: 'Passwords are hashed with bcrypt cost 12. Missing accounts compare against a dummy hash and always return a uniform 401 message to prevent email enumeration.',
  },
  {
    id: '04',
    title: 'SHA-256 JWT revocation blacklist',
    layer: 'Sessions',
    detail: 'Logout immediately records the SHA-256 token digest in SQLite until expiration, invalidating signed-out cookies and Bearer tokens immediately.',
  },
  {
    id: '05',
    title: 'HttpOnly cookie + CSRF guard',
    layer: 'Browser Defense',
    detail: 'The web client authenticates with HttpOnly, SameSite cookies instead of localStorage JWTs, protected by Origin, Referer, Sec-Fetch-Site, and custom header checks.',
  },
  {
    id: '06',
    title: 'Automated probe & traversal shield',
    layer: 'Edge Telemetry',
    detail: 'Requests probing .env, .git, wp-admin, shell scripts, credentials, or encoded ../ paths are blocked cleanly and recorded with anonymized IP hashes.',
  },
  {
    id: '07',
    title: '100% parameterized SQLite queries',
    layer: 'Database',
    detail: 'All queries use prepared statements with ? placeholders under WAL mode and foreign_keys=ON—eliminating SQL injection structurally.',
  },
  {
    id: '08',
    title: 'Strict CORS, CSP & rate limiting',
    layer: 'Network',
    detail: 'Helmet enforces strict API CSP, DENY frame options, nosniff, and HSTS (prod). Bounded rate limiters throttle API, auth, upload, and AI routes.',
  },
  {
    id: '09',
    title: 'Formula-safe CSV & ownership checks',
    layer: 'Authorization',
    detail: 'Application reads, updates, deletes, and CSV exports enforce server-side ownership checks and neutralize Excel/Sheets formula injection prefixes.',
  },
];

/**
 * Returns sanitized aggregate security posture & telemetry (zero PII, tokens, or raw IPs).
 */
export function getSecurityOverviewController(_req, res) {
  try {
    const snapshot = SecurityEventModel.getAggregateSnapshot();
    return res.status(200).json({
      status: 'hardened',
      generatedAt: new Date().toISOString(),
      snapshot,
      controls: SECURITY_CONTROLS,
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load security overview.' });
  }
}

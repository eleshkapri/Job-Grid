import { SecurityEventModel } from '../models/securityEvent.model.js';

const PROBE_RULES = [
  { category: 'Environment files', pattern: /(\/\.env(?:\b|\.)|config\.env|env\.bak)/i },
  { category: 'Git & CI metadata', pattern: /(\/\.git(?:\/|$)|\/\.github\/|\/\.gitlab-ci|\/\.svn\/|\/\.hg\/)/i },
  { category: 'WordPress & CMS', pattern: /(\/wp-admin|\/wp-login|\/wp-content|\/wp-includes|\/xmlrpc\.php|\/joomla|\/drupal)/i },
  { category: 'Encoded & traversal paths', pattern: /(\.\.|%2e%2e|%252e|%00|\\)/i },
  { category: 'Script & backdoor candidates', pattern: /(\.php\d?$|\.asp$|\.aspx$|\.jsp$|\.cgi$|\/shell|\/webshell|\/phpmyadmin|\/pma\/)/i },
  { category: 'Cloud & SSH credentials', pattern: /(\/\.aws\/|\/\.ssh\/|\/id_rsa|\/\.npmrc|\/\.docker\/|\/credentials\.json)/i },
  { category: 'Backups & configuration', pattern: /(\.sql$|\.bak$|\.old$|\.zip$|\.tar\.gz$|\/web\.config|\/\.htaccess)/i },
  { category: 'Debug & server information', pattern: /(\/server-status|\/actuator|\/phpinfo|\/debug\/|\/metrics$)/i },
  { category: 'Admin & management routes', pattern: /(\/admin(?:\/|$)|\/administrator|\/console(?:\/|$)|\/manager\/html)/i },
];

const API_INJECTION_RULES = [
  { category: 'Encoded & traversal paths', pattern: /(\.\.|%2e%2e|%252e|%00|\\)/i },
  { category: 'Encoded SQLi / XSS probes', pattern: /(union(?:%20|\+|\s)+select|%27(?:%20|\+|\s)*(?:or|and)(?:%20|\+|\s)*\d|;\s*drop\s+table|<script|%3cscript|javascript:|onerror=|onload=)/i },
];

/**
 * Intercepts and records automated vulnerability scanner probes (including encoded SQLi/XSS).
 * Returns 404/400 with zero framework fingerprinting.
 */
export function probeGuard(req, res, next) {
  const rawUrl = String(req.originalUrl || req.url || '');
  const pathOnly = rawUrl.split('?')[0] || '/';

  // Guard API routes against path traversal and obvious encoded SQLi/XSS scanner payloads
  if (pathOnly.startsWith('/api/')) {
    for (const rule of API_INJECTION_RULES) {
      if (rule.pattern.test(rawUrl)) {
        SecurityEventModel.record({
          category: rule.category,
          method: req.method,
          path: pathOnly,
          statusCode: 400,
          ip: req.ip,
          reason: rule.category === 'Encoded & traversal paths' ? 'Traversal sequence in API path' : 'Encoded injection probe in URL',
        });
        return res.status(400).json({ error: 'Invalid request path.' });
      }
    }
    return next();
  }

  for (const rule of PROBE_RULES) {
    if (rule.pattern.test(rawUrl)) {
      SecurityEventModel.record({
        category: rule.category,
        method: req.method,
        path: pathOnly,
        statusCode: 404,
        ip: req.ip,
        reason: 'Automated probe blocked',
      });
      return res.status(404).json({ error: 'Not found.' });
    }
  }

  return next();
}

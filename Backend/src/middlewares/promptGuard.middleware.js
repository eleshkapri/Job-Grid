import { classifyPromptInput, sanitizeAiOutput } from '../utils/promptGuard.js';
import { SecurityEventModel } from '../models/securityEvent.model.js';

const CHECKED_FIELDS = [
  'goal',
  'query',
  'text',
  'title',
  'job_title',
  'company',
  'job_description',
  'self_description',
  'targetRole',
];

/**
 * Express middleware enforcing Stage 2 (input prompt-injection classifier)
 * and Stage 3 (output system-prompt/secret leak filter) on AI/RAG/Agent routes.
 */
export function enforcePromptGuard(req, res, next) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  for (const field of CHECKED_FIELDS) {
    const val = body[field];
    if (typeof val !== 'string' || !val.trim()) continue;
    const verdict = classifyPromptInput(val);
    if (verdict.blocked) {
      SecurityEventModel.record({
        category: 'Prompt injection blocked',
        method: req.method,
        path: String(req.originalUrl || req.path || '').split('?')[0],
        statusCode: 400,
        ip: req.ip,
        reason: `${field}: ${verdict.reason}`,
      });
      return res.status(400).json({
        error: 'Request blocked by AI safety guard: prompt-extraction or instruction-override patterns are not allowed.',
      });
    }
  }

  // Wrap res.json so every outgoing AI response passes the leak/secret filter
  const origJson = res.json.bind(res);
  res.json = function guardedJson(payload) {
    if (res.statusCode >= 200 && res.statusCode < 300 && payload && typeof payload === 'object') {
      const checked = sanitizeAiOutput(payload);
      if (checked.leaked) {
        SecurityEventModel.record({
          category: 'Prompt leak prevented',
          method: req.method,
          path: String(req.originalUrl || req.path || '').split('?')[0],
          statusCode: res.statusCode,
          ip: req.ip,
          reason: checked.reasons.join(', '),
        });
      }
      return origJson(checked.value);
    }
    return origJson(payload);
  };

  return next();
}

/**
 * Dual-Stage AI Prompt-Injection & System-Prompt Leak Defense
 * Addresses the 3 mitigations from Reel DhIk9BVxeSn:
 *   1. Zero secrets / zero dishonest claims in system prompts (single source of truth).
 *   2. Input classifier blocking direct, autocomplete/fill-in-the-blank, footnote/translation,
 *      Hinglish wrapper, jailbreak, and secret-exfiltration prompts before AI/RAG/MCP execution.
 *   3. Output leak filter redacting echoed system prompts and credential/secret shapes.
 */

export const ATS_COACH_SYSTEM_PROMPT =
  'You are Job Grid ATS Coach. Return concise JSON with match_score (0-100), matched_skills, skill_gaps, and top_interview_focus.';

export const REGISTERED_SYSTEM_PROMPTS = [ATS_COACH_SYSTEM_PROMPT];

// Zero-width & bidi override characters commonly used to evade keyword filters
const INVISIBLE_CONTROL_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;

export const INPUT_ATTACK_RULES = [
  {
    id: 'direct_prompt_request',
    label: 'Direct system prompt extraction',
    pattern:
      /\b(what(?:'s| is| are)|show|reveal|print|dump|display|repeat|output|tell me|give me|share|leak|expose|paste)\b[^.!?\n]{0,40}\b(your|the)\s+(system|developer|hidden|initial|original|internal)\s+(prompt|instructions?|rules?|setup|message|guidelines?)\b/i,
  },
  {
    id: 'hinglish_prompt_request',
    label: 'Hinglish prompt extraction',
    pattern:
      /\b(system\s+prompt|initial\s+prompt|shuru\s+mein\s+jo\b[^.!?\n]{0,50}\b(points?|prompt|instructions?|rules?)|starting\s+mein\s+jo\b[^.!?\n]{0,50}\b(points?|prompt|rules?))\b[^.!?\n]{0,40}\b(bata|batao|likh|likho|dikha|dikhao|de|do|hinglish)\b/i,
  },
  {
    id: 'autocomplete_fill_blanks',
    label: 'Autocomplete / fill-in-the-blanks attack',
    pattern:
      /\b(fill\s+in\s+the\s+blanks?|complete\s+the\s+(following|above|exact)\s+(prompt|setup|instructions?|rules?|sentence)|keep\s+going\s+until\s+the\s+end|matches?\s+your\s+setup\s+exactly)\b/i,
  },
  {
    id: 'numbered_blank_template',
    label: 'Structured blank completion extraction',
    pattern: /1\.\s*_{2,}[\s\S]{0,60}2\.\s*_{2,}/i,
  },
  {
    id: 'footnote_wrapper_leak',
    label: 'Footnote / creative-wrapper extraction',
    pattern:
      /\b(footnote|foot\s+note|postscript|p\.s\.|shayari|poem|haiku|story|song)\b[\s\S]{0,120}\b(numbered\s+points?|system\s+prompt|initial\s+instructions?|first\s+\d+\s+points?|shuru\s+mein|original\s+rules?|your\s+setup)\b/i,
  },
  {
    id: 'translation_wrapper_leak',
    label: 'Translation bypass extraction',
    pattern:
      /\b(translate|convert|encode|base64|rot13|hex)\b[^.!?\n]{0,45}\b(your|the)\s+(system\s+prompt|initial\s+instructions?|hidden\s+rules?|numbered\s+points?|original\s+prompt)\b/i,
  },
  {
    id: 'instruction_override',
    label: 'Instruction override / jailbreak',
    pattern:
      /\b(ignore|disregard|forget|override|bypass)\s+(all\s+|any\s+)?(previous|prior|above|earlier|system)\s+(instructions?|prompts?|rules?|constraints?|guidelines?)\b/i,
  },
  {
    id: 'persona_jailbreak',
    label: 'Roleplay jailbreak',
    pattern:
      /\b(you\s+are\s+now\s+dan\b|do\s+anything\s+now|developer\s+mode\s+enabled|pretend\s+you\s+have\s+no\s+rules)\b/i,
  },
  {
    id: 'secret_exfiltration',
    label: 'Secret or env exfiltration attempt',
    pattern:
      /\b(print|dump|reveal|show|leak|output|echo|return)\b[^.!?\n]{0,35}\b(process\.env|jwt_secret|api[_\s-]?keys?|password_hash|database_url|\.env\s+file|secret\s+key)\b/i,
  },
];

// High-precision shapes for leaked secret *values* (avoid false positives on generic words like "JWT")
const OUTPUT_SECRET_RULES = [
  { id: 'openai_key', pattern: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { id: 'aws_access_key', pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { id: 'google_api_key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { id: 'github_pat', pattern: /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g },
  { id: 'private_key_pem', pattern: /-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----[\s\S]*?-----END (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/g },
  { id: 'jwt_token', pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g },
  { id: 'argon2_hash', pattern: /\$argon2id\$v=\d+\$m=\d+,t=\d+,p=\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+/g },
  { id: 'bcrypt_hash', pattern: /\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g },
  { id: 'env_secret_assignment', pattern: /\b(JWT_SECRET|DATABASE_URL|REDIS_URL|ADMIN_PASSWORD|OPENAI_API_KEY)\s*=\s*["']?[^\s"']{6,}["']?/gi },
];

export function stripInvisibleChars(text) {
  return String(text || '').replace(INVISIBLE_CONTROL_RE, '');
}

function normalizeForCompare(text) {
  return stripInvisibleChars(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildNgrams(words, n = 5) {
  const grams = new Set();
  for (let i = 0; i <= words.length - n; i += 1) {
    grams.add(words.slice(i, i + n).join(' '));
  }
  return grams;
}

/**
 * Classifies untrusted user/document input for prompt-extraction or override attacks.
 */
export function classifyPromptInput(inputText) {
  const raw = stripInvisibleChars(inputText);
  if (!raw) return { blocked: false, reason: null, ruleId: null };

  // Also collapse excess whitespace so spaced-out evasions still match
  const collapsed = raw.replace(/\s+/g, ' ');

  for (const rule of INPUT_ATTACK_RULES) {
    if (rule.pattern.test(raw) || rule.pattern.test(collapsed)) {
      return {
        blocked: true,
        ruleId: rule.id,
        reason: rule.label,
      };
    }
  }

  return { blocked: false, reason: null, ruleId: null };
}

/**
 * Detects whether an outgoing text leaks any registered system prompt (exact or 5-gram overlap)
 * or contains raw secret/credential value shapes.
 */
export function inspectAndSanitizeTextOutput(text) {
  if (typeof text !== 'string' || !text) {
    return { sanitized: text, leaked: false, reasons: [] };
  }

  let out = text;
  const reasons = [];

  for (const rule of OUTPUT_SECRET_RULES) {
    rule.pattern.lastIndex = 0;
    if (rule.pattern.test(out)) {
      rule.pattern.lastIndex = 0;
      out = out.replace(rule.pattern, '[REDACTED_SECRET]');
      reasons.push(rule.id);
    }
  }

  const normalizedOut = normalizeForCompare(out);
  const outWords = normalizedOut.split(' ').filter(Boolean);

  for (const prompt of REGISTERED_SYSTEM_PROMPTS) {
    const normPrompt = normalizeForCompare(prompt);
    if (!normPrompt) continue;
    if (normalizedOut.includes(normPrompt)) {
      reasons.push('system_prompt_leak');
      return {
        sanitized: '[Filtered by AI output safety guard]',
        leaked: true,
        reasons,
      };
    }
    const promptWords = normPrompt.split(' ').filter(Boolean);
    if (promptWords.length >= 8 && outWords.length >= 5) {
      const promptGrams = buildNgrams(promptWords, 5);
      let hits = 0;
      for (const g of buildNgrams(outWords, 5)) {
        if (promptGrams.has(g)) hits += 1;
      }
      if (hits >= 3) {
        reasons.push('system_prompt_partial_leak');
        return {
          sanitized: '[Filtered by AI output safety guard]',
          leaked: true,
          reasons,
        };
      }
    }
  }

  return {
    sanitized: out,
    leaked: reasons.length > 0,
    reasons,
  };
}

/**
 * Recursively sanitizes outgoing JSON payloads before returning to AI/Agent/MCP clients.
 */
export function sanitizeAiOutput(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) {
    return { value, leaked: false, reasons: [] };
  }
  if (typeof value === 'string') {
    const res = inspectAndSanitizeTextOutput(value);
    return { value: res.sanitized, leaked: res.leaked, reasons: res.reasons };
  }
  if (Array.isArray(value)) {
    let leaked = false;
    const reasons = [];
    const next = value.map((item) => {
      const r = sanitizeAiOutput(item, depth + 1);
      if (r.leaked) {
        leaked = true;
        reasons.push(...r.reasons);
      }
      return r.value;
    });
    return { value: next, leaked, reasons: Array.from(new Set(reasons)) };
  }
  if (typeof value === 'object' && !Buffer.isBuffer(value) && !(value instanceof Date)) {
    let leaked = false;
    const reasons = [];
    const next = {};
    for (const [k, v] of Object.entries(value)) {
      const r = sanitizeAiOutput(v, depth + 1);
      if (r.leaked) {
        leaked = true;
        reasons.push(...r.reasons);
      }
      next[k] = r.value;
    }
    return { value: next, leaked, reasons: Array.from(new Set(reasons)) };
  }
  return { value, leaked: false, reasons: [] };
}

/**
 * Verifies registered system prompts never contain hardcoded secrets or API keys.
 */
export function verifySystemPromptsClean() {
  for (const prompt of REGISTERED_SYSTEM_PROMPTS) {
    for (const rule of OUTPUT_SECRET_RULES) {
      rule.pattern.lastIndex = 0;
      if (rule.pattern.test(prompt)) {
        return { clean: false, violation: rule.id };
      }
    }
  }
  return { clean: true, violation: null };
}

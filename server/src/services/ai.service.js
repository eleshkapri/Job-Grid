const SKILL_BANK = [
  { name: 'React', aliases: ['react', 'reactjs', 'react.js'], category: 'Frontend' },
  { name: 'Next.js', aliases: ['next.js', 'nextjs'], category: 'Frontend' },
  { name: 'TypeScript', aliases: ['typescript'], category: 'Language' },
  { name: 'JavaScript', aliases: ['javascript', 'ecmascript'], category: 'Language' },
  { name: 'HTML', aliases: ['html', 'html5'], category: 'Frontend' },
  { name: 'CSS', aliases: ['css', 'css3', 'scss', 'sass'], category: 'Frontend' },
  { name: 'Tailwind CSS', aliases: ['tailwind', 'tailwindcss'], category: 'Frontend' },
  { name: 'Redux', aliases: ['redux', 'rtk', 'zustand'], category: 'Frontend' },
  { name: 'Vue', aliases: ['vue', 'vuejs', 'vue.js'], category: 'Frontend' },
  { name: 'Angular', aliases: ['angular'], category: 'Frontend' },
  { name: 'Three.js', aliases: ['three.js', 'threejs', 'webgl', 'react three fiber'], category: 'Frontend' },
  { name: 'Responsive Design', aliases: ['responsive design', 'mobile-first', 'responsive ui'], category: 'Frontend' },
  { name: 'Accessibility', aliases: ['accessibility', 'a11y', 'wcag'], category: 'Frontend' },
  { name: 'Node.js', aliases: ['node.js', 'nodejs'], category: 'Backend' },
  { name: 'Express', aliases: ['express', 'express.js', 'expressjs'], category: 'Backend' },
  { name: 'REST API', aliases: ['rest api', 'restful', 'rest apis'], category: 'Backend' },
  { name: 'GraphQL', aliases: ['graphql'], category: 'Backend' },
  { name: 'WebSockets', aliases: ['websocket', 'websockets', 'socket.io'], category: 'Backend' },
  { name: 'Microservices', aliases: ['microservices', 'micro-services'], category: 'Architecture' },
  { name: 'System Design', aliases: ['system design', 'distributed systems', 'scalability'], category: 'Architecture' },
  { name: 'Python', aliases: ['python', 'fastapi', 'django', 'flask'], category: 'Language' },
  { name: 'Java', aliases: ['java', 'spring boot', 'springboot'], category: 'Language' },
  { name: 'C++', aliases: ['c++', 'cpp'], category: 'Language' },
  { name: 'Go', aliases: ['golang', ' go '], category: 'Language' },
  { name: 'SQL', aliases: ['sql', 'relational database'], category: 'Database' },
  { name: 'SQLite', aliases: ['sqlite', 'better-sqlite3'], category: 'Database' },
  { name: 'PostgreSQL', aliases: ['postgresql', 'postgres'], category: 'Database' },
  { name: 'MySQL', aliases: ['mysql'], category: 'Database' },
  { name: 'MongoDB', aliases: ['mongodb', 'mongo', 'mongoose'], category: 'Database' },
  { name: 'Redis', aliases: ['redis', 'caching'], category: 'Database' },
  { name: 'Docker', aliases: ['docker', 'containerization', 'containers'], category: 'DevOps' },
  { name: 'Kubernetes', aliases: ['kubernetes', 'k8s'], category: 'DevOps' },
  { name: 'AWS', aliases: ['aws', 'amazon web services', 'ec2', 's3', 'lambda'], category: 'Cloud' },
  { name: 'CI/CD', aliases: ['ci/cd', 'github actions', 'jenkins', 'gitlab ci'], category: 'DevOps' },
  { name: 'Git', aliases: ['git', 'github', 'gitlab'], category: 'Tooling' },
  { name: 'Linux', aliases: ['linux', 'bash', 'unix'], category: 'DevOps' },
  { name: 'JWT', aliases: ['jwt', 'json web token', 'oauth', 'oidc'], category: 'Security' },
  { name: 'OWASP / Security', aliases: ['owasp', 'csrf', 'xss', 'rate limiting', 'bcrypt', 'security', 'authentication'], category: 'Security' },
  { name: 'Testing', aliases: ['jest', 'vitest', 'cypress', 'playwright', 'unit test', 'unit testing', 'automated testing'], category: 'Quality' },
  { name: 'DSA', aliases: ['data structures', 'algorithms', 'dsa', 'leetcode'], category: 'CS Core' },
  { name: 'Vite', aliases: ['vite', 'webpack', 'bundler'], category: 'Tooling' },
  { name: 'Figma', aliases: ['figma', 'ui/ux', 'design system'], category: 'Design' },
  { name: 'Chrome Extensions', aliases: ['chrome extension', 'manifest v3', 'browser extension'], category: 'Platform' },
  { name: 'Machine Learning', aliases: ['machine learning', 'llm', 'genai', 'ai ', 'rag', 'embeddings'], category: 'AI' },
];

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countAliasOccurrences(haystack, alias) {
  const clean = alias.trim();
  if (!clean) return 0;
  // Safe boundaries: allow trailing sentence punctuation ("React."), keep "Java" != "JavaScript" and "go" != "good"
  const re = new RegExp(`(^|[^a-z0-9+#])${escapeRegExp(clean)}(?=$|[^a-z0-9+#]|\\.(?![a-z0-9]))`, 'gi');
  const matches = haystack.match(re);
  return matches ? matches.length : 0;
}

export function extractKeywords(text = '') {
  const lowered = ` ${String(text || '').toLowerCase()} `;
  return SKILL_BANK.filter((entry) =>
    entry.aliases.some((alias) => countAliasOccurrences(lowered, alias) > 0)
  ).map((entry) => entry.name);
}

function extractSkillsWithWeights(text = '') {
  const lowered = ` ${String(text || '').toLowerCase()} `;
  const preferredMatch = /(?:preferred|nice to have|bonus|plus)\s*[:\-]?/i.exec(lowered);
  const preferredStart = preferredMatch ? preferredMatch.index : -1;
  const preferredBlock = preferredStart >= 0 ? lowered.slice(preferredStart, preferredStart + 400) : '';

  const requiredMatch = /(?:required|must have|qualifications|requirements)\s*[:\-]?/i.exec(lowered);
  let requiredBlock = '';
  if (requiredMatch) {
    const reqEnd =
      preferredStart > requiredMatch.index
        ? preferredStart
        : Math.min(lowered.length, requiredMatch.index + 600);
    requiredBlock = lowered.slice(requiredMatch.index, reqEnd);
  }

  const found = [];
  for (const entry of SKILL_BANK) {
    let freq = 0;
    for (const alias of entry.aliases) {
      freq += countAliasOccurrences(lowered, alias);
    }
    if (freq <= 0) continue;

    const inRequired = requiredBlock
      ? entry.aliases.some((a) => countAliasOccurrences(requiredBlock, a) > 0)
      : false;
    const inPreferred = preferredBlock
      ? entry.aliases.some((a) => countAliasOccurrences(preferredBlock, a) > 0)
      : false;

    const severity =
      inPreferred && !inRequired ? 'low' : inRequired || freq >= 2 ? 'high' : 'medium';

    found.push({
      name: entry.name,
      category: entry.category,
      frequency: freq,
      severity,
    });
  }

  return found.sort((a, b) => {
    const rank = { high: 3, medium: 2, low: 1 };
    return rank[b.severity] - rank[a.severity] || b.frequency - a.frequency;
  });
}

function inferRoleTitle(rawTitle, jdText) {
  if (rawTitle && rawTitle.trim().length >= 2) return rawTitle.trim();
  const firstLine = String(jdText || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
  if (firstLine && firstLine.length <= 72) return firstLine;
  return 'Software Engineer';
}

const QUESTION_TEMPLATES = {
  React: {
    question: 'How do you prevent unnecessary re-renders and keep state predictable in a complex React application?',
    intention: 'Checks rendering mental model, memoization trade-offs, and practical component architecture.',
    answer: 'Walk through reconciliation, colocation of state, memo/useMemo/useCallback with concrete profiling evidence, splitting context providers, and keying list items reliably.',
  },
  TypeScript: {
    question: 'How do discriminated unions and generics help catch runtime bugs at API boundaries?',
    intention: 'Tests practical type modeling instead of superficial `any` usage.',
    answer: 'Demonstrate modeling `{ ok: true, data } | { ok: false, error }` responses, narrowing with type guards, and validating untrusted JSON before trusting static types.',
  },
  'Node.js': {
    question: 'Explain the Node.js event loop and what happens when a route performs heavy synchronous work.',
    intention: 'Evaluates backend concurrency awareness and latency debugging skills.',
    answer: 'Describe timers/poll/check phases and microtask queues, explain why CPU-bound parsing blocks all users, and mention worker threads, streaming, or bounded limits.',
  },
  Express: {
    question: 'How should Express middleware be ordered to defend against CSRF, oversized payloads, and unhandled errors?',
    intention: 'Checks production backend hygiene and security awareness.',
    answer: 'Place security headers, probe guards, and CORS first; then strict body caps, cookie parsing, CSRF origin/header verification, payload sanitizers, route auth/ownership, and a centralized error handler that leaks zero stack traces.',
  },
  SQL: {
    question: 'How do you design indexes and eliminate SQL injection across relational queries?',
    intention: 'Tests query performance tuning and secure data-access habits.',
    answer: 'Always bind parameters via `?` placeholders rather than string interpolation, inspect query plans (`EXPLAIN QUERY PLAN`), and add composite indexes matching high-frequency `WHERE`/`ORDER BY` columns.',
  },
  SQLite: {
    question: 'When is SQLite with WAL mode a strong production fit, and what are its write concurrency trade-offs?',
    intention: 'Verifies architectural judgment rather than blindly picking heavy databases.',
    answer: 'Explain single-process sub-millisecond reads, WAL allowing concurrent readers alongside one writer, `busy_timeout` + `foreign_keys = ON`, and when you would scale out to Postgres for multi-node writes.',
  },
  'OWASP / Security': {
    question: 'Walk through the authentication and authorization checks you enforce on a multi-user web API.',
    intention: 'Separates toy apps from production-ready engineers (OWASP Top 10 / Broken Access Control).',
    answer: 'Cover bcrypt/argon2 adaptive hashing, timing-safe uniform 401 errors, rate limiting, HttpOnly/SameSite cookies + CSRF checks, server-side JWT revocation, strict input validation, and owner-scoped `403` enforcement per resource.',
  },
  'REST API': {
    question: 'How do you design idempotent, predictable REST endpoints with clear HTTP status codes?',
    intention: 'Assesses contract clarity and frontend-backend ergonomics.',
    answer: 'Distinguish 400 (validation), 401 (unauthenticated), 403 (forbidden), 404 (missing), 409 (conflict), 413 (payload too large), and 429 (rate limited); keep JSON error shapes consistent and sanitize external URLs.',
  },
  'System Design': {
    question: 'How would you scale a job aggregation API that polls 4 external ATS boards without hurting response latency?',
    intention: 'Tests fault tolerance, caching, timeouts, and graceful degradation.',
    answer: 'Use parallel `Promise.all` with per-upstream `AbortSignal.timeout`, deduplicate keys, keep a TTL cache, normalize external payloads, and return fallback curated items instead of failing the whole request.',
  },
  Docker: {
    question: 'What practices keep a Node.js production Docker image small, reproducible, and secure?',
    intention: 'Checks deployment maturity beyond local dev.',
    answer: 'Use multi-stage builds, pinned minimal base images, `.dockerignore`, non-root USER, `npm ci --omit=dev`, zero baked-in `.env` secrets, and explicit health checks.',
  },
  Testing: {
    question: 'How do you decide what to cover with integration tests versus unit tests for an API?',
    intention: 'Checks engineering discipline and confidence in shipping refactors.',
    answer: 'Focus integration tests on security boundaries (auth, CSRF, ownership 403, magic-byte uploads, CSV escape, rate limits) using isolated temp DBs, plus fast unit tests on pure validators and parsers.',
  },
  Git: {
    question: 'How do you handle a bad commit on a shared branch without disrupting teammates?',
    intention: 'Evaluates day-to-day collaboration safety.',
    answer: 'Use `git revert` on shared branches to preserve history rather than force-pushing, bisect to isolate regressions, and keep feature PRs scoped and reviewed.',
  },
  DSA: {
    question: 'When would you choose a Hash Set/Map over array scanning in a job deduplication pipeline?',
    intention: 'Checks practical Big-O intuition applied to real code.',
    answer: 'Replacing nested `includes`/`some` checks ($O(n^2)$) with a keyed `Set`/`Map` reduces deduplication and keyword matching to $O(n)$ time with minimal memory overhead.',
  },
};

function buildTechnicalQuestions(targetSkills, roleTitle) {
  const questions = [];
  for (const skill of targetSkills) {
    if (questions.length >= 6) break;
    const tpl = QUESTION_TEMPLATES[skill];
    if (tpl) {
      questions.push({ skill, ...tpl });
    }
  }

  const fallbacks = [
    {
      skill: 'Architecture',
      question: `How did you structure your most recent ${roleTitle} project to keep business logic cleanly separated from UI and routing?`,
      intention: 'Assesses maintainability and modular thinking.',
      answer: 'Explain layered separation: thin routes → validators → controllers → services/models → DB, paired with feature-modular frontend folders and a centralized API client.',
    },
    {
      skill: 'Debugging',
      question: 'Describe a subtle production or browser bug you tracked down from symptoms to root cause.',
      intention: 'Tests systematic troubleshooting instead of trial-and-error.',
      answer: 'Walk through reproducing reliably, checking network/console/logs, isolating variables, applying the minimal root-cause fix, and writing a regression test to prevent recurrence.',
    },
    {
      skill: 'Security',
      question: 'How do you safely handle user-uploaded files (like PDF resumes) so attackers cannot serve HTML or executables?',
      intention: 'Checks defense-in-depth beyond checking file extensions.',
      answer: 'Buffer in memory with a hard size limit, verify magic bytes (not just MIME/extension), save under UUID names outside static public routes, and serve downloads with `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.',
    },
    {
      skill: 'Performance',
      question: 'What is your approach to diagnosing a sluggish page or slow API endpoint?',
      intention: 'Looks for measurement-first engineering habits.',
      answer: 'Measure first with browser DevTools/Web Vitals or `performance.now()` on server queries, eliminate waterfalls, add indexes or caching where needed, and re-measure to confirm improvement.',
    },
  ];

  for (const fb of fallbacks) {
    if (questions.length >= 5) break;
    if (!questions.some((q) => q.question === fb.question)) {
      questions.push(fb);
    }
  }

  return questions;
}

function buildBehavioralQuestions(roleTitle, companyLabel) {
  return [
    {
      question: `Why ${companyLabel}, and what draws you specifically to this ${roleTitle} role?`,
      intention: 'Checks genuine research, product empathy, and clear motivation.',
      answer: `Connect one concrete thing ${companyLabel} ships with a real problem you solved in a recent project, keeping the answer focused and authentic in under 60 seconds.`,
    },
    {
      question: 'Tell me about a time you had to ship a project under a tight deadline without sacrificing code quality or security.',
      intention: 'Evaluates prioritization, trade-off judgment, and reliability.',
      answer: 'Use STAR: state the deadline constraint, what you deliberately scoped out, the core non-negotiables you protected (validation, auth, core tests), and the measurable outcome.',
    },
    {
      question: 'Describe a disagreement with a teammate or code reviewer about an implementation approach. How did you resolve it?',
      intention: 'Tests communication maturity and low-ego collaboration.',
      answer: 'Focus on anchoring the debate around objective metrics (latency, maintainability, security risk), listening first, agreeing on a testable compromise, and documenting the decision.',
    },
    {
      question: 'Share a mistake or bug that slipped past you and what you changed permanently so it could not happen again.',
      intention: 'Checks accountability and continuous learning.',
      answer: 'Own the mistake directly without blaming tools, explain the blast radius and fix, then highlight the guardrail you added (automated test, CI check, validator, or checklist).',
    },
  ];
}

function buildPreparationPlan(skillGaps, matchedSkills, roleTitle) {
  const highGaps = skillGaps.filter((g) => g.severity === 'high').map((g) => g.skill);
  const otherGaps = skillGaps.filter((g) => g.severity !== 'high').map((g) => g.skill);
  const coreFocus = matchedSkills.slice(0, 3).join(', ') || roleTitle;

  return [
    {
      day: 1,
      focus: highGaps.length > 0 ? `Close High-Priority Gaps (${highGaps.slice(0, 2).join(', ')})` : `Deepen Core Stack (${coreFocus})`,
      tasks: [
        highGaps.length > 0
          ? `Review core concepts and build one tiny working example covering ${highGaps.slice(0, 2).join(' and ')}.`
          : `Re-read your strongest project architecture and trace data flow end-to-end across ${coreFocus}.`,
        'Write down 3 quantified impact bullets from your real projects (latency, test count, automation speed, error reduction).',
      ],
    },
    {
      day: 2,
      focus: 'Resume Alignment & ATS Keyword Tuning',
      tasks: [
        `Ensure every genuinely known skill matching this JD appears naturally in your Headline, Skills, and Project bullets.`,
        otherGaps.length > 0
          ? `Evaluate which secondary keywords (${otherGaps.slice(0, 3).join(', ')}) you can honestly learn or reference from side projects.`
          : 'Trim generic adjectives and verify PDF layout parses cleanly as plain selectable text.',
      ],
    },
    {
      day: 3,
      focus: 'System Design, Security & Trade-offs',
      tasks: [
        'Practice explaining authentication, CSRF/CORS, ownership checks, input validation, and file upload hardening on a whiteboard.',
        'Rehearse database indexing, caching TTLs, timeout handling, and why SQLite WAL fits vs when to migrate to Postgres.',
      ],
    },
    {
      day: 4,
      focus: 'Behavioral STAR Stories & Cold Referral Outreach',
      tasks: [
        'Draft 4 crisp STAR stories covering: tight deadline, tough bug, disagreement/review, and learning from a mistake.',
        'Send 2 concise cold-referral emails using the Cold Referral Email tab with the exact posting link/Job ID attached.',
      ],
    },
    {
      day: 5,
      focus: 'Timed Mock Interview & Final Polish',
      tasks: [
        'Answer every Technical & Behavioral question in this report aloud without reading the model answers first.',
        'Prepare 3 thoughtful questions for the hiring manager about team ownership, deployment cadence, and first-90-day impact.',
      ],
    },
  ];
}

function buildColdEmails({ candidateName, roleTitle, companyLabel, matchedSkills, jobUrl, portfolioUrl, linkedinUrl }) {
  const proofSkills = matchedSkills.slice(0, 3).join(', ') || 'React, Node.js, and SQLite';
  const safeName = candidateName || 'Candidate';
  const linksLine = [portfolioUrl && `Portfolio/GitHub: ${portfolioUrl}`, linkedinUrl && `LinkedIn: ${linkedinUrl}`]
    .filter(Boolean)
    .join(' | ');
  const roleRef = jobUrl ? `${roleTitle} (${jobUrl})` : roleTitle;

  return {
    referral: {
      label: 'Cold Referral Request',
      tip: 'Keep under 110 words. Lead with the exact role/ID, 2 proof points, and give them an easy out so busy engineers actually reply.',
      subject: `Quick referral ask — ${roleTitle} at ${companyLabel}`,
      body: [
        'Hi [First Name],',
        '',
        `I hope your week is going well. I noticed the ${roleRef} opening at ${companyLabel} and saw you work on the engineering team there.`,
        '',
        `Quick snapshot of my fit:`,
        `• Hands-on experience with ${proofSkills} across full-stack production apps.`,
        `• Recently built Job Grid (React, Express 5, SQLite WAL, Chrome MV3) with full OWASP-style auth, CSRF, magic-byte uploads, and automated security tests.`,
        linksLine ? `• ${linksLine}` : '• Happy to send my resume PDF and GitHub repo immediately.',
        '',
        `If it looks like a fit, would you be open to putting in a referral? Totally understand if you are swamped—either way, thanks for reading.`,
        '',
        `Best,`,
        safeName,
      ].join('\n'),
    },
    hiringManager: {
      label: 'Hiring Manager / Recruiter',
      tip: 'Lead with value and direct keyword overlap with the JD—never paste your whole resume.',
      subject: `${roleTitle} applicant — ${proofSkills}`,
      body: [
        'Hi [Name],',
        '',
        `I just applied for the ${roleRef} role at ${companyLabel} and wanted to briefly share why my background overlaps strongly with what your team is hiring for.`,
        '',
        `Most recently I engineered a full-stack platform using ${proofSkills}—focusing on clean modular architecture, security hardening (timing-safe auth, token revocation, strict server-side validation), and responsive UI parity.`,
        linksLine ? linksLine : 'My resume and GitHub project walkthrough are attached for quick review.',
        '',
        'Would love to connect for a quick 10-minute chat if my profile matches what you need.',
        '',
        'Regards,',
        safeName,
      ].join('\n'),
    },
    followUp: {
      label: '5-Day Polite Follow-Up',
      tip: 'Short, warm bump replying in the same email thread—zero guilt language.',
      subject: `Re: Quick referral ask — ${roleTitle} at ${companyLabel}`,
      body: [
        'Hi [First Name],',
        '',
        `Just floating this back up briefly in case it got buried during the week. I am still very excited about the ${roleTitle} opening at ${companyLabel}${jobUrl ? ` (${jobUrl})` : ''}.`,
        '',
        `No worries at all if now is not a good time—appreciate your help either way!`,
        '',
        'Best,',
        safeName,
      ].join('\n'),
    },
  };
}

export function generateFullAtsReport({
  user,
  profile,
  title,
  company,
  jobUrl,
  jobDescription,
  selfDescription,
  resumeText,
  resumeName,
}) {
  const roleTitle = inferRoleTitle(title, jobDescription);
  const companyLabel = company?.trim() || 'your team';

  const jdWeighted = extractSkillsWithWeights(`${roleTitle}\n${jobDescription}`);
  const effectiveJdSkills =
    jdWeighted.length > 0
      ? jdWeighted
      : [
          { name: 'React', category: 'Frontend', frequency: 1, severity: 'high' },
          { name: 'JavaScript', category: 'Language', frequency: 1, severity: 'high' },
          { name: 'Node.js', category: 'Backend', frequency: 1, severity: 'medium' },
          { name: 'REST API', category: 'Backend', frequency: 1, severity: 'medium' },
          { name: 'SQL', category: 'Database', frequency: 1, severity: 'medium' },
          { name: 'Git', category: 'Tooling', frequency: 1, severity: 'low' },
        ];

  const profileSkills = Array.isArray(profile?.skills) ? profile.skills : [];
  const candidateCorpus = [
    profileSkills.join(' '),
    profile?.headline || '',
    profile?.summary || '',
    (profile?.experience || []).map((e) => `${e.role || ''} ${e.company || ''}`).join(' '),
    (profile?.education || []).map((e) => `${e.degree || ''} ${e.school || ''}`).join(' '),
    selfDescription || '',
    resumeText || '',
  ].join('\n');

  const detectedCandidateSkills = new Set([
    ...profileSkills.map((s) => String(s).trim().toLowerCase()),
    ...extractKeywords(candidateCorpus).map((s) => s.toLowerCase()),
  ]);

  const matchedSkills = [];
  const skillGaps = [];

  for (const item of effectiveJdSkills) {
    const aliasHit =
      detectedCandidateSkills.has(item.name.toLowerCase()) ||
      (SKILL_BANK.find((b) => b.name === item.name)?.aliases || []).some((a) =>
        detectedCandidateSkills.has(a.trim().toLowerCase())
      );

    if (aliasHit) {
      matchedSkills.push(item.name);
    } else {
      skillGaps.push({
        skill: item.name,
        category: item.category,
        severity: item.severity,
        recommendation:
          item.severity === 'high'
            ? `Prioritize hands-on evidence for ${item.name}—it is heavily emphasized in this JD.`
            : `Consider referencing ${item.name} only if you have real experience or build a compact demo.`,
      });
    }
  }

  // Weighted match score (high gaps weigh 3, medium 2, low 1)
  const weightOf = (sev) => (sev === 'high' ? 3 : sev === 'medium' ? 2 : 1);
  let totalWeight = 0;
  let matchedWeight = 0;
  for (const item of effectiveJdSkills) {
    const w = weightOf(item.severity);
    totalWeight += w;
    if (matchedSkills.includes(item.name)) matchedWeight += w;
  }

  const keywordPct = totalWeight > 0 ? (matchedWeight / totalWeight) * 68 : 40;
  const hasResume = Boolean(resumeName || profile?.has_resume || (resumeText && resumeText.length > 40));
  const hasMetrics = /\d+\s*(%|x|ms|s\b|\+|users|requests|tests|hours|days)/i.test(candidateCorpus);
  const hasLinks = Boolean(profile?.linkedin_url || profile?.portfolio_url);
  const hasHeadline = Boolean(profile?.headline && profile.headline.trim().length > 5);

  const bonus =
    (hasResume ? 10 : 0) +
    (hasMetrics ? 8 : 0) +
    (hasLinks ? 7 : 0) +
    (hasHeadline ? 5 : 0);

  const matchScore = Math.min(Math.max(Math.round(keywordPct + bonus), 22), 98);

  const atsChecklist = [
    {
      label: 'Resume document parsed',
      status: hasResume ? 'pass' : 'warn',
      detail: hasResume
        ? `Using ${resumeName || profile?.resume_original_name || 'uploaded resume'} + profile context.`
        : 'Upload a PDF/DOCX resume for sharper keyword detection and 1-click portal attachment.',
    },
    {
      label: 'Quantified impact metrics',
      status: hasMetrics ? 'pass' : 'warn',
      detail: hasMetrics
        ? 'Detected measurable outcomes (numbers, %, ms, or counts) in your background.'
        : 'Add measurable metrics (e.g., "cut latency 40%", "5 passing security tests") to stand out to recruiters.',
    },
    {
      label: 'Portfolio / LinkedIn links',
      status: hasLinks ? 'pass' : 'warn',
      detail: hasLinks
        ? 'External profile links are ready for autofill and referral emails.'
        : 'Add your GitHub or LinkedIn URL in Profile so cold referral emails include proof instantly.',
    },
    {
      label: 'Role-aligned headline',
      status: hasHeadline ? 'pass' : 'warn',
      detail: hasHeadline
        ? `Current headline: "${profile.headline}"`
        : `Add a crisp headline targeting "${roleTitle}" to boost recruiter search ranking.`,
    },
    {
      label: 'Critical skill coverage',
      status: skillGaps.filter((g) => g.severity === 'high').length === 0 ? 'pass' : 'warn',
      detail:
        skillGaps.filter((g) => g.severity === 'high').length === 0
          ? 'All high-priority skills detected in this JD are represented in your profile.'
          : `${skillGaps.filter((g) => g.severity === 'high').length} high-priority gap(s) flagged in the Skill Gaps sidebar.`,
    },
  ];

  const coldEmails = buildColdEmails({
    candidateName: user?.name || 'Candidate',
    roleTitle,
    companyLabel,
    matchedSkills,
    jobUrl,
    portfolioUrl: profile?.portfolio_url || '',
    linkedinUrl: profile?.linkedin_url || '',
  });

  const technicalQuestions = buildTechnicalQuestions(
    [...skillGaps.filter((g) => g.severity === 'high').map((g) => g.skill), ...matchedSkills],
    roleTitle
  );
  const behavioralQuestions = buildBehavioralQuestions(roleTitle, companyLabel);
  const preparationPlan = buildPreparationPlan(skillGaps, matchedSkills, roleTitle);

  return {
    title: roleTitle,
    company: company?.trim() || '',
    job_url: jobUrl || '',
    job_description: jobDescription,
    self_description: selfDescription || '',
    used_resume_name: resumeName || (profile?.has_resume ? profile.resume_original_name || 'Saved Resume' : ''),
    match_score: matchScore,
    matched_skills: matchedSkills,
    skill_gaps: skillGaps,
    technical_questions: technicalQuestions,
    behavioral_questions: behavioralQuestions,
    preparation_plan: preparationPlan,
    ats_checklist: atsChecklist,
    cold_emails: coldEmails,
    tailored_pitch: coldEmails.hiringManager.body,
  };
}

export function formatReportAsMarkdown(report) {
  const lines = [
    `# ATS & Interview Prep Report — ${report.title}`,
    report.company ? `**Company:** ${report.company}` : null,
    `**Match Score:** ${report.match_score}%`,
    report.used_resume_name ? `**Resume Analyzed:** ${report.used_resume_name}` : null,
    `**Generated:** ${report.created_at}`,
    '',
    '## Matched Skills',
    report.matched_skills.length > 0 ? report.matched_skills.map((s) => `- ${s}`).join('\n') : '_None matched yet._',
    '',
    '## Skill Gaps (By Severity)',
    report.skill_gaps.length > 0
      ? report.skill_gaps.map((g) => `- **[${g.severity.toUpperCase()}]** ${g.skill} — ${g.recommendation}`).join('\n')
      : '_Zero gaps flagged._',
    '',
    '## Technical Interview Questions',
    ...report.technical_questions.map(
      (q, i) => `### Q${i + 1}: ${q.question}\n- **Intention:** ${q.intention}\n- **Model Answer:** ${q.answer}\n`
    ),
    '## Behavioral Questions',
    ...report.behavioral_questions.map(
      (q, i) => `### Q${i + 1}: ${q.question}\n- **Intention:** ${q.intention}\n- **Model Answer:** ${q.answer}\n`
    ),
    '## Preparation Roadmap',
    ...report.preparation_plan.map(
      (d) => `### Day ${d.day}: ${d.focus}\n${d.tasks.map((t) => `- ${t}`).join('\n')}\n`
    ),
    '## Cold Referral Email Draft',
    report.cold_emails?.referral
      ? `**Subject:** ${report.cold_emails.referral.subject}\n\n${report.cold_emails.referral.body}\n`
      : '',
  ].filter((item) => item !== null);

  return lines.join('\n');
}

// Legacy quick-scanner wrapper (preserved for backwards compatibility)
export function analyzeCandidateMatch({ user, profile, jobTitle, company, jobDescription }) {
  const full = generateFullAtsReport({
    user,
    profile,
    title: jobTitle,
    company,
    jobUrl: '',
    jobDescription: jobDescription || `${jobTitle} ${company}`,
    selfDescription: '',
    resumeText: '',
    resumeName: '',
  });

  return {
    matchScore: full.match_score,
    matchedSkills: full.matched_skills,
    missingSkills: full.skill_gaps.map((g) => g.skill),
    skillGaps: full.skill_gaps,
    atsOptimizationSuggestions: full.ats_checklist.map((c) => `${c.label}: ${c.detail}`),
    tailoredPitch: full.tailored_pitch,
    analyzedAt: new Date().toISOString(),
  };
}

export function buildProfileOptimization({ existingSkills = [], targetRole }) {
  const recommended = [
    'React',
    'TypeScript',
    'JavaScript',
    'Tailwind CSS',
    'Node.js',
    'REST API',
    'SQLite',
    'Git',
  ];

  const merged = [];
  const seen = new Set();
  for (const s of [...existingSkills, ...recommended]) {
    const clean = String(s || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(clean);
  }

  return {
    headline: `${targetRole} | React, Node.js & Full-Stack Web Architecture`,
    summary: `Detail-oriented ${targetRole} focused on building responsive, accessible, and security-hardened web applications across React, REST APIs, and relational databases.`,
    skills: merged,
  };
}

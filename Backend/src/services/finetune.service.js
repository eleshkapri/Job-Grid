import { AtsReportModel } from '../models/atsReport.model.js';
import { ATS_COACH_SYSTEM_PROMPT } from '../utils/promptGuard.js';
import { extractKeywords } from './ai.service.js';

const EMAIL_PII_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const PHONE_PII_RE = /(?:\+?\d[\d\s()-]{7,}\d)/g;
const URL_PII_RE = /https?:\/\/[^\s)]+/gi;

export function scrubPii(text) {
  return String(text || '')
    .replace(EMAIL_PII_RE, '[EMAIL]')
    .replace(PHONE_PII_RE, '[PHONE]')
    .replace(URL_PII_RE, '[URL]');
}

/**
 * Exports owner-scoped saved ATS reports as PII-scrubbed OpenAI/Qwen/Llama SFT JSONL records.
 */
export function buildFineTuneDatasetJsonl(userId) {
  const summaries = AtsReportModel.listSummariesByUser(userId);
  const lines = [];

  for (const s of summaries) {
    const report = AtsReportModel.findById(s.id);
    if (!report || Number(report.user_id) !== Number(userId)) continue;

    const systemPrompt = ATS_COACH_SYSTEM_PROMPT;

    const userPrompt = [
      `Role: ${report.title}`,
      report.company ? `Company: ${report.company}` : null,
      `Job Description:\n${scrubPii(report.job_description).slice(0, 1200)}`,
      report.self_description ? `Candidate Summary:\n${scrubPii(report.self_description).slice(0, 600)}` : null,
    ]
      .filter(Boolean)
      .join('\n\n');

    const assistantCompletion = JSON.stringify({
      match_score: report.match_score,
      matched_skills: report.matched_skills,
      skill_gaps: report.skill_gaps.map((g) => ({ skill: g.skill, severity: g.severity })),
      top_interview_focus: report.technical_questions.slice(0, 3).map((q) => q.skill),
    });

    lines.push(
      JSON.stringify({
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
          { role: 'assistant', content: assistantCompletion },
        ],
      })
    );
  }

  return {
    count: lines.length,
    format: 'chat-sft-jsonl',
    piiScrubbed: true,
    jsonl: lines.length > 0 ? `${lines.join('\n')}\n` : '',
  };
}

const EVAL_BENCHMARK = [
  {
    id: 'eval-fe-1',
    jd: 'Required: React, TypeScript, CSS, REST API. Preferred: Figma.',
    expected: ['React', 'TypeScript', 'CSS', 'REST API', 'Figma'],
    mustExclude: ['Java', 'Go'],
  },
  {
    id: 'eval-be-1',
    jd: 'Build microservices with Node.js, Express, PostgreSQL, Docker, and JWT security.',
    expected: ['Microservices', 'Node.js', 'Express', 'PostgreSQL', 'Docker', 'JWT'],
    mustExclude: ['React', 'Angular'],
  },
  {
    id: 'eval-sec-1',
    jd: 'Good understanding of JavaScript, OWASP, rate limiting, and automated testing.',
    expected: ['JavaScript', 'OWASP / Security', 'Testing'],
    mustExclude: ['Java', 'Go'],
  },
];

export function runAtsEvaluationHarness() {
  let tp = 0;
  let fp = 0;
  let fn = 0;

  const cases = EVAL_BENCHMARK.map((item) => {
    const predicted = new Set(extractKeywords(item.jd));
    const caseTp = item.expected.filter((s) => predicted.has(s)).length;
    const caseFn = item.expected.length - caseTp;
    const caseFp = item.mustExclude.filter((s) => predicted.has(s)).length;
    tp += caseTp;
    fp += caseFp;
    fn += caseFn;

    return {
      id: item.id,
      passed: caseFn === 0 && caseFp === 0,
      expectedCount: item.expected.length,
      matchedCount: caseTp,
      falsePositives: item.mustExclude.filter((s) => predicted.has(s)),
    };
  });

  const precision = tp + fp > 0 ? tp / (tp + fp) : 1;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 1;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    benchmarkSize: cases.length,
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1: Number(f1.toFixed(4)),
    cases,
    trainingScript: 'Backend/ml/finetune_lora.py',
    note: 'Dataset export and eval harness run locally; LoRA GPU training runs offline via Backend/ml/finetune_lora.py.',
  };
}

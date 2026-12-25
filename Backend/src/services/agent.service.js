import { ProfileModel } from '../models/profile.model.js';
import { ApplicationModel } from '../models/application.model.js';
import { getAllJobs } from './jobs.service.js';
import { generateFullAtsReport } from './ai.service.js';
import { queryUserVectors } from './vector.service.js';
import { emitToUser } from './ws.service.js';
import { classifyPromptInput, sanitizeAiOutput } from '../utils/promptGuard.js';
import { sanitizeText } from '../utils/security.js';

const MAX_AGENT_STEPS = 5;

function pushStep(steps, userId, step) {
  const entry = {
    step: steps.length + 1,
    tool: step.tool,
    status: step.status,
    summary: step.summary,
    data: step.data,
    ts: new Date().toISOString(),
  };
  steps.push(entry);
  emitToUser(userId, 'agent:step', entry);
}

/**
 * Bounded multi-step AI Career Agent executing an allowlisted tool-calling workflow.
 * Never runs arbitrary code or shell commands; strictly scoped to `user.id`.
 */
export async function runCareerAgent({
  user,
  goal,
  remoteOnly = false,
  autoSave = false,
  topMatches = 3,
}) {
  const cleanGoal = sanitizeText(goal || 'Frontend Software Engineer', 200);
  const guardCheck = classifyPromptInput(cleanGoal);
  if (guardCheck.blocked) {
    const err = new Error('Request blocked by AI safety guard.');
    err.statusCode = 400;
    throw err;
  }
  const limit = Math.min(Math.max(1, Number(topMatches) || 3), Math.min(MAX_AGENT_STEPS, 5));
  const steps = [];
  const profile = ProfileModel.getFullByUserId(user.id);

  // Step 1: Query user's RAG vector store for resume/profile evidence
  const ragHits = queryUserVectors({ userId: user.id, query: cleanGoal, topK: 4 });
  const ragContext = ragHits.map((h) => h.content).join('\n');
  pushStep(steps, user.id, {
    tool: 'rag_retrieve',
    status: 'completed',
    summary:
      ragHits.length > 0
        ? `Retrieved ${ragHits.length} relevant resume/profile chunk(s) from your private vector store.`
        : 'No indexed vector chunks yet — falling back to structured profile skills & summary.',
    data: { chunkCount: ragHits.length, topScore: ragHits[0]?.score ?? 0 },
  });

  // Step 2: Search deduplicated live/cached ATS job feed
  const allJobs = await getAllJobs();
  const terms = cleanGoal
    .toLowerCase()
    .split(/[\s,/]+/)
    .filter((t) => t.length >= 2 && !['find', 'jobs', 'job', 'for', 'me', 'best', 'top', 'remote', 'role', 'roles'].includes(t));

  const rankedJobs = allJobs
    .filter((job) => !remoteOnly || /remote/i.test(`${job.location} ${job.type}`))
    .map((job) => {
      const hay = `${job.title} ${job.company} ${job.description || ''}`.toLowerCase();
      const hits = terms.filter((t) => hay.includes(t)).length;
      return { job, hits };
    })
    .filter((x) => terms.length === 0 || x.hits > 0)
    .sort((a, b) => b.hits - a.hits);

  const selectedJobs = (rankedJobs.length > 0 ? rankedJobs : allJobs.map((job) => ({ job, hits: 0 })))
    .slice(0, limit)
    .map((x) => x.job);

  pushStep(steps, user.id, {
    tool: 'search_jobs',
    status: 'completed',
    summary: `Scanned ${allJobs.length} openings and selected ${selectedJobs.length} top candidate(s) for "${cleanGoal}".`,
    data: { scanned: allJobs.length, selected: selectedJobs.map((j) => `${j.title} @ ${j.company}`) },
  });

  // Step 3: Score job fit using ATS engine + retrieved RAG context
  const recommendations = selectedJobs.map((job) => {
    const analysis = generateFullAtsReport({
      user,
      profile,
      title: job.title,
      company: job.company,
      jobUrl: job.url,
      jobDescription: `${job.title} at ${job.company}. ${job.description || 'Full-stack software engineering, REST API, SQL, Git.'}`,
      selfDescription: ragContext,
      resumeText: ragContext,
      resumeName: profile.resume_original_name || '',
    });
    return {
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      source: job.source,
      url: job.url,
      match_score: analysis.match_score,
      matched_skills: analysis.matched_skills.slice(0, 6),
      high_priority_gaps: analysis.skill_gaps.filter((g) => g.severity === 'high').map((g) => g.skill).slice(0, 4),
      referral_email: analysis.cold_emails.referral,
    };
  });
  recommendations.sort((a, b) => b.match_score - a.match_score);

  pushStep(steps, user.id, {
    tool: 'score_job_fit',
    status: 'completed',
    summary: `Scored ${recommendations.length} roles (best match: ${recommendations[0]?.match_score ?? 0}%).`,
    data: { scores: recommendations.map((r) => ({ role: r.title, score: r.match_score })) },
  });

  // Step 4: Draft outreach for the top-matched role
  const topMatch = recommendations[0] || null;
  pushStep(steps, user.id, {
    tool: 'draft_outreach',
    status: 'completed',
    summary: topMatch
      ? `Prepared cold referral draft for ${topMatch.title} at ${topMatch.company}.`
      : 'No role available to draft outreach.',
    data: { target: topMatch ? `${topMatch.title} @ ${topMatch.company}` : null },
  });

  // Step 5 (optional, explicit consent required): Save top role to tracker
  let savedApplication = null;
  if (autoSave && topMatch) {
    savedApplication = ApplicationModel.create(user.id, {
      job_title: topMatch.title,
      company: topMatch.company,
      source: topMatch.source,
      source_url: topMatch.url,
      status: 'applied',
      notes: `Auto-saved by AI Career Agent (match ${topMatch.match_score}%). Goal: ${cleanGoal}`,
    });
    emitToUser(user.id, 'application:created', { id: savedApplication.id, company: savedApplication.company });
    pushStep(steps, user.id, {
      tool: 'save_application',
      status: 'completed',
      summary: `Saved "${topMatch.title}" at ${topMatch.company} to your SQLite tracker.`,
      data: { applicationId: savedApplication.id },
    });
  } else {
    pushStep(steps, user.id, {
      tool: 'save_application',
      status: 'skipped',
      summary: 'Skipped auto-save (explicit user confirmation required to modify tracker).',
      data: { autoSave: false },
    });
  }

  emitToUser(user.id, 'agent:done', { goal: cleanGoal, matchCount: recommendations.length });

  const safeOutput = sanitizeAiOutput({
    goal: cleanGoal,
    mode: 'deterministic-tool-agent (zero external LLM key required)',
    steps,
    recommendations,
    savedApplication,
  });

  return safeOutput.value;
}

import fs from 'fs';
import path from 'path';
import { ProfileModel } from '../models/profile.model.js';
import { AtsReportModel } from '../models/atsReport.model.js';
import { resolveStoredResumePath } from '../middlewares/upload.middleware.js';
import { detectResumeExtension, sanitizeText } from '../utils/security.js';
import { extractResumeText } from '../utils/resumeText.js';
import { getCachedJobsStats } from '../services/jobs.service.js';
import {
  clearUserVectors,
  getUserVectorStats,
  indexUserDocument,
  queryUserVectors,
} from '../services/vector.service.js';
import { runCareerAgent } from '../services/agent.service.js';
import { buildFineTuneDatasetJsonl, runAtsEvaluationHarness } from '../services/finetune.service.js';
import { emitToUser } from '../services/ws.service.js';
import { sanitizeMultilineText } from '../utils/security.js';
import {
  analyzeCandidateMatch,
  buildProfileOptimization,
  formatReportAsMarkdown,
  generateFullAtsReport,
} from '../services/ai.service.js';
import {
  validateAnalyzeMatch,
  validateCreateAtsReport,
  validateOptimizeProfile,
} from '../validators/ai.validator.js';

export function getAiStatusController(_req, res) {
  try {
    const jobsMeta = getCachedJobsStats();
    return res.status(200).json({
      status: 'operational',
      engine: 'Job Grid ATS & Prep Engine',
      atsParsers: ['Greenhouse', 'Lever', 'Ashby', 'Workable', 'LinkedIn', 'Naukri'],
      liveIndexedJobs: jobsMeta.cachedCount,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(500).json({ error: 'Service check failed.' });
  }
}

export function analyzeMatchController(req, res) {
  try {
    const parsed = validateAnalyzeMatch(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const profile = ProfileModel.getFullByUserId(req.user.id);
    const result = analyzeCandidateMatch({
      user: req.user,
      profile,
      jobTitle: parsed.data.job_title,
      company: parsed.data.company,
      jobDescription: parsed.data.job_description,
    });
    return res.status(200).json(result);
  } catch {
    return res.status(500).json({ error: 'Failed to analyze job match.' });
  }
}

export function optimizeProfileController(req, res) {
  try {
    const parsed = validateOptimizeProfile(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const current = ProfileModel.getFullByUserId(req.user.id);
    const optimization = buildProfileOptimization({
      existingSkills: current.skills,
      targetRole: parsed.data.targetRole,
    });
    const updated = ProfileModel.updateOptimization(req.user.id, optimization);

    return res.status(200).json({
      success: true,
      message: 'Profile headline, summary, and skills updated in SQLite.',
      ...optimization,
      profile: updated,
    });
  } catch {
    return res.status(500).json({ error: 'Failed to optimize profile.' });
  }
}

export async function createAtsReportController(req, res) {
  try {
    const parsed = validateCreateAtsReport(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ error: parsed.error });
    }

    const profile = ProfileModel.getFullByUserId(req.user.id);
    let resumeText = '';
    let resumeName = '';

    if (req.file?.buffer) {
      // Strictly verify magic bytes on inline report uploads too
      const detected = detectResumeExtension(req.file.buffer);
      if (!detected) {
        return res.status(400).json({
          error: 'Uploaded file contents do not match a valid PDF, DOC, or DOCX document.',
        });
      }
      resumeText = extractResumeText(req.file.buffer, detected.mime);
      resumeName = path.basename(sanitizeText(req.file.originalname || `resume${detected.ext}`, 160));
    } else if (parsed.data.use_saved_resume) {
      const raw = ProfileModel.getRawByUserId(req.user.id);
      if (raw?.resume_path) {
        const fullPath = resolveStoredResumePath(raw.resume_path);
        if (fullPath && fs.existsSync(fullPath)) {
          const buf = await fs.promises.readFile(fullPath);
          resumeText = extractResumeText(buf, raw.resume_mime || '');
          resumeName = raw.resume_original_name || 'Saved Resume';
        }
      }
    }

    const hasProfileContext =
      (Array.isArray(profile.skills) && profile.skills.length > 0) ||
      Boolean(profile.headline) ||
      Boolean(profile.summary);

    if (!resumeText && !parsed.data.self_description && !hasProfileContext) {
      return res.status(400).json({
        error: 'Upload a resume, add a quick self-description, or save skills in your Profile first.',
      });
    }

    const generated = generateFullAtsReport({
      user: req.user,
      profile,
      title: parsed.data.title,
      company: parsed.data.company,
      jobUrl: parsed.data.job_url,
      jobDescription: parsed.data.job_description,
      selfDescription: parsed.data.self_description,
      resumeText,
      resumeName,
    });

    const saved = AtsReportModel.create(req.user.id, generated);

    // Index saved report & optional resume snippet into user's private RAG vector store
    try {
      const ragText = [
        `Role: ${saved.title} at ${saved.company}`,
        `Matched Skills: ${saved.matched_skills.join(', ')}`,
        `Skill Gaps: ${saved.skill_gaps.map((g) => `${g.skill} (${g.severity})`).join(', ')}`,
        resumeText ? resumeText.slice(0, 4000) : parsed.data.self_description || '',
      ].filter(Boolean).join('\n');
      indexUserDocument({
        userId: req.user.id,
        sourceType: 'ats_report',
        sourceId: String(saved.id),
        title: `${saved.title}${saved.company ? ` @ ${saved.company}` : ''}`,
        text: ragText,
      });
    } catch {
      // Non-fatal: report creation already succeeded
    }

    emitToUser(req.user.id, 'ats:created', {
      id: saved.id,
      title: saved.title,
      match_score: saved.match_score,
    });

    return res.status(201).json({ report: saved });
  } catch {
    return res.status(500).json({ error: 'Unable to generate ATS report.' });
  }
}

export function listAtsReportsController(req, res) {
  try {
    const reports = AtsReportModel.listSummariesByUser(req.user.id);
    return res.status(200).json({ reports });
  } catch {
    return res.status(500).json({ error: 'Unable to fetch saved reports.' });
  }
}

export function getAtsReportByIdController(req, res) {
  return res.status(200).json({ report: req.atsReport });
}

export function deleteAtsReportController(req, res) {
  try {
    AtsReportModel.deleteOwned(req.atsReport.id, req.user.id);
    return res.status(200).json({ success: true, message: 'Report deleted.' });
  } catch {
    return res.status(500).json({ error: 'Unable to delete report.' });
  }
}

export function exportAtsReportController(req, res) {
  try {
    const md = formatReportAsMarkdown(req.atsReport);
    const slug = sanitizeText(req.atsReport.title || 'report', 48)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'report';

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="job-grid-ats-${slug}.md"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).send(md);
  } catch {
    return res.status(500).json({ error: 'Unable to export prep sheet.' });
  }
}

export function getRagStatsController(req, res) {
  try {
    return res.status(200).json(getUserVectorStats(req.user.id));
  } catch {
    return res.status(500).json({ error: 'Unable to load vector index stats.' });
  }
}

export async function indexRagDocumentController(req, res) {
  try {
    const sourceType = sanitizeText(req.body?.source_type || 'profile', 40);
    const title = sanitizeText(req.body?.title || 'Candidate Context', 120);
    let text = sanitizeMultilineText(req.body?.text || '', 15000);

    // Convenience: if caller sends source_type=profile with no explicit text, index full saved profile + vault resume
    if (!text && sourceType === 'profile') {
      const profile = ProfileModel.getFullByUserId(req.user.id);
      const raw = ProfileModel.getRawByUserId(req.user.id);
      let resumeText = '';
      if (raw?.resume_path) {
        const fullPath = resolveStoredResumePath(raw.resume_path);
        if (fullPath && fs.existsSync(fullPath)) {
          const buf = await fs.promises.readFile(fullPath);
          resumeText = extractResumeText(buf, raw.resume_mime || '');
        }
      }
      text = [
        profile.headline,
        profile.summary,
        Array.isArray(profile.skills) && profile.skills.length > 0 ? `Skills: ${profile.skills.join(', ')}` : '',
        (profile.experience || []).map((e) => `${e.role || ''} at ${e.company || ''} (${e.duration || ''})`).join('\n'),
        (profile.education || []).map((e) => `${e.degree || ''} - ${e.school || ''} (${e.year || ''})`).join('\n'),
        resumeText,
      ].filter(Boolean).join('\n\n');
    }

    if (!text || text.trim().length < 20) {
      return res.status(400).json({ error: 'Provide at least 20 characters of text or fill your Profile first.' });
    }

    const result = indexUserDocument({
      userId: req.user.id,
      sourceType,
      sourceId: req.body?.source_id ? sanitizeText(String(req.body.source_id), 80) : null,
      title,
      text,
    });
    return res.status(201).json({ ...result, stats: getUserVectorStats(req.user.id) });
  } catch {
    return res.status(500).json({ error: 'Unable to index document chunks.' });
  }
}

export function queryRagController(req, res) {
  try {
    const query = sanitizeText(req.body?.query || '', 400);
    if (!query || query.length < 2) {
      return res.status(400).json({ error: 'Enter a search query (at least 2 characters).' });
    }
    const topK = Math.min(Math.max(1, Number.parseInt(req.body?.topK, 10) || 5), 15);
    const sourceType = req.body?.source_type ? sanitizeText(req.body.source_type, 40) : null;
    const matches = queryUserVectors({ userId: req.user.id, query, topK, sourceType });
    return res.status(200).json({ query, matches, stats: getUserVectorStats(req.user.id) });
  } catch {
    return res.status(500).json({ error: 'Unable to query vector index.' });
  }
}

export function clearRagChunksController(req, res) {
  try {
    const result = clearUserVectors(req.user.id);
    return res.status(200).json({ success: true, ...result });
  } catch {
    return res.status(500).json({ error: 'Unable to clear vector index.' });
  }
}

export async function runAgentController(req, res) {
  try {
    const goal = sanitizeText(req.body?.goal || '', 200);
    if (!goal || goal.length < 2) {
      return res.status(400).json({ error: 'Provide a target role or career goal (at least 2 characters).' });
    }
    const result = await runCareerAgent({
      user: req.user,
      goal,
      remoteOnly: Boolean(req.body?.remoteOnly),
      autoSave: Boolean(req.body?.autoSave),
      topMatches: req.body?.topMatches,
    });
    return res.status(200).json(result);
  } catch {
    return res.status(500).json({ error: 'AI Career Agent run failed.' });
  }
}

export function exportFinetuneController(req, res) {
  try {
    const dataset = buildFineTuneDatasetJsonl(req.user.id);
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="job-grid-sft-dataset.jsonl"');
    res.setHeader('X-Record-Count', String(dataset.count));
    res.setHeader('X-PII-Scrubbed', 'true');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return res.status(200).send(dataset.jsonl);
  } catch {
    return res.status(500).json({ error: 'Unable to export fine-tuning dataset.' });
  }
}

export function getFinetuneEvalController(_req, res) {
  try {
    return res.status(200).json(runAtsEvaluationHarness());
  } catch {
    return res.status(500).json({ error: 'Unable to run evaluation harness.' });
  }
}
